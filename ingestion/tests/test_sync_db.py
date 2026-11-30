"""The scheduled sync against the local database."""

from __future__ import annotations

from collections.abc import Iterator
from dataclasses import replace
from datetime import UTC, date, datetime

import psycopg
import pytest
from conftest import remove_source

from metrimunch_ingest.load.runs import register_source, settle_reminders
from metrimunch_ingest.models import Trigger
from metrimunch_ingest.sources import MANUAL_PRICES, SourceDefinition
from metrimunch_ingest.sync import run_sync

pytestmark = pytest.mark.database

Conn = psycopg.Connection[dict[str, object]]


@pytest.fixture(autouse=True)
def forget_checks(db: Conn) -> Iterator[None]:
    """Removes the sync-check rows these tests add, so the admin page isn't cluttered."""
    row = db.execute("select coalesce(max(id), 0) as last from public.sync_checks").fetchone()
    assert row is not None
    yield
    db.execute("delete from public.sync_checks where id > %s", (row["last"],))


def now() -> datetime:
    return datetime.now(UTC)


@pytest.fixture
def manual_source(db: Conn, unique_slug: str) -> Iterator[SourceDefinition]:
    source = replace(MANUAL_PRICES, slug=unique_slug, name="Test manual source")
    register_source(db, source)
    yield source
    cleanup(db, unique_slug)


@pytest.fixture
def automated_source(db: Conn, unique_slug: str) -> Iterator[SourceDefinition]:
    source = replace(
        MANUAL_PRICES,
        slug=unique_slug,
        name="Test automated source",
        source_type="licensed_database",
        access_method="api",
        terms_reviewed_on=date(2026, 12, 1),
    )
    register_source(db, source)
    yield source
    cleanup(db, unique_slug)


def cleanup(db: Conn, slug: str) -> None:
    db.execute(
        """delete from public.data_quality_issues
           where entity_table = 'sources' and entity_id in (select id from public.sources where slug = %s)""",
        (slug,),
    )
    remove_source(db, slug, None)


def reminders(db: Conn, slug: str, status: str = "open") -> int:
    row = db.execute(
        """select count(*) as n from public.data_quality_issues q
           join public.sources s on s.id = q.entity_id
           where s.slug = %s and q.issue_code = 'manual_refresh_due' and q.status = %s""",
        (slug, status),
    ).fetchone()
    assert row is not None
    return int(row["n"])  # type: ignore[call-overload]


def request_refresh(db: Conn, slug: str) -> None:
    db.execute(
        "insert into public.refresh_requests (source_id) select id from public.sources where slug = %s",
        (slug,),
    )


class FakeCollector:
    def __init__(self, fail: bool = False) -> None:
        self.fail = fail
        self.triggers: list[Trigger] = []

    def refresh(self, database_url: str, trigger: Trigger, triggered_by: str) -> str:
        self.triggers.append(trigger)
        if self.fail:
            raise RuntimeError("the source returned 503 three times")
        return "Ran: 2 changed."


def test_flags_a_manual_source_once_and_moves_its_schedule_on(
    database_url: str, db: Conn, manual_source: SourceDefinition
) -> None:
    registry = {manual_source.slug: manual_source}
    first = run_sync(
        database_url, "schedule", "test", now=now, only=manual_source.slug, registry=registry
    )
    assert [reminder.slug for reminder in first.manual] == [manual_source.slug]
    assert reminders(db, manual_source.slug) == 1

    # Tomorrow's check: no longer due, and no second reminder.
    second = run_sync(
        database_url, "schedule", "test", now=now, only=manual_source.slug, registry=registry
    )
    assert second.due == []
    assert reminders(db, manual_source.slug) == 1


def test_an_admin_request_makes_a_source_due_and_is_answered(
    database_url: str, db: Conn, manual_source: SourceDefinition
) -> None:
    registry = {manual_source.slug: manual_source}
    run_sync(database_url, "schedule", "test", now=now, only=manual_source.slug, registry=registry)
    request_refresh(db, manual_source.slug)

    summary = run_sync(
        database_url, "schedule", "test", now=now, only=manual_source.slug, registry=registry
    )
    assert summary.manual[0].reason == "request"
    row = db.execute(
        """select r.status, r.outcome from public.refresh_requests r
           join public.sources s on s.id = r.source_id where s.slug = %s""",
        (manual_source.slug,),
    ).fetchone()
    assert row is not None
    assert row["status"] == "handled"
    assert "manual download" in str(row["outcome"])


def test_a_manual_run_settles_the_reminder(
    database_url: str, db: Conn, manual_source: SourceDefinition
) -> None:
    run_sync(
        database_url,
        "schedule",
        "test",
        now=now,
        only=manual_source.slug,
        registry={manual_source.slug: manual_source},
    )
    source = db.execute(
        "select id from public.sources where slug = %s", (manual_source.slug,)
    ).fetchone()
    assert source is not None
    settle_reminders(db, str(source["id"]), "Refreshed by run 123.")
    assert reminders(db, manual_source.slug) == 0
    assert reminders(db, manual_source.slug, "resolved") == 1


def test_runs_an_automated_collector_as_an_admin_request_when_asked(
    database_url: str, db: Conn, automated_source: SourceDefinition
) -> None:
    collector = FakeCollector()
    request_refresh(db, automated_source.slug)
    summary = run_sync(
        database_url,
        "schedule",
        "test",
        now=now,
        only=automated_source.slug,
        registry={automated_source.slug: automated_source},
        collectors={automated_source.slug: collector},
    )
    assert summary.ran == [automated_source.slug]
    assert collector.triggers == ["admin_request"]
    pending = db.execute(
        """select count(*) as n from public.refresh_requests r join public.sources s on s.id = r.source_id
           where s.slug = %s and r.status = 'pending'""",
        (automated_source.slug,),
    ).fetchone()
    assert pending is not None and pending["n"] == 0


def test_a_failing_collector_is_reported_not_raised(
    database_url: str, automated_source: SourceDefinition
) -> None:
    summary = run_sync(
        database_url,
        "schedule",
        "test",
        now=now,
        only=automated_source.slug,
        registry={automated_source.slug: automated_source},
        collectors={automated_source.slug: FakeCollector(fail=True)},
    )
    assert summary.ran == []
    assert "503" in summary.failures[0]


def test_every_check_is_recorded(
    database_url: str, db: Conn, manual_source: SourceDefinition
) -> None:
    before = db.execute("select count(*) as n from public.sync_checks").fetchone()
    run_sync(
        database_url,
        "manual",
        "test",
        now=now,
        only=manual_source.slug,
        registry={manual_source.slug: manual_source},
    )
    after = db.execute("select count(*) as n from public.sync_checks").fetchone()
    assert before is not None and after is not None
    assert int(after["n"]) == int(before["n"]) + 1  # type: ignore[call-overload]
