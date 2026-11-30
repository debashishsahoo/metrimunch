"""The scheduled refresh: work out which sources are due and deal with each.

Runs daily from GitHub Actions. Each source still refreshes only on its own
interval (30 days by default); the daily check is what lets an admin's
refresh request be picked up within a day.

A source is handled according to its access decision in `sources.py`:

- automated, allowed, with a collector: the collector runs.
- manual (the terms rule out automation): a "manual refresh due" reminder
  is raised for review, and the job reports it so a GitHub issue can be
  opened. Nothing is fetched. The reminder closes itself when someone runs
  the ingest by hand.
"""

from __future__ import annotations

import json
from collections.abc import Callable, Mapping
from dataclasses import asdict, dataclass, field
from datetime import datetime
from pathlib import Path
from typing import Literal, Protocol

import psycopg

from metrimunch_ingest.adapters.open_food_facts.collector import OpenFoodFactsCollector
from metrimunch_ingest.load.runs import connect, register_source, settle_reminders
from metrimunch_ingest.models import Trigger
from metrimunch_ingest.sources import OPEN_FOOD_FACTS, SOURCES, SourceDefinition


class AutomatedCollector(Protocol):
    """A source that may be fetched by software. Returns a one-line outcome."""

    def refresh(self, database_url: str, trigger: Trigger, triggered_by: str) -> str: ...


# Sources with an automated collector, by slug. A source only gets one once
# its terms have been read and allow automated access (see sources.py).
COLLECTORS: dict[str, AutomatedCollector] = {
    OPEN_FOOD_FACTS.slug: OpenFoodFactsCollector(),
}


@dataclass
class DueSource:
    source_id: str
    slug: str
    name: str
    homepage_url: str | None
    access_method: str
    access_allowed: bool
    reason: Literal["schedule", "request", "forced"]
    request_ids: list[str] = field(default_factory=list)

    @property
    def is_manual(self) -> bool:
        return self.access_method == "manual"


@dataclass
class ManualReminder:
    slug: str
    name: str
    homepage_url: str | None
    reason: str


@dataclass
class SyncSummary:
    checked_at: str
    due: list[str] = field(default_factory=list)
    ran: list[str] = field(default_factory=list)
    manual: list[ManualReminder] = field(default_factory=list)
    failures: list[str] = field(default_factory=list)

    def to_json(self) -> str:
        return json.dumps(asdict(self), indent=2)


def find_due(
    conn: psycopg.Connection[dict[str, object]],
    now: datetime,
    only: str | None = None,
    force: bool = False,
) -> list[DueSource]:
    """Sources due by schedule, asked for by an admin, or forced by name."""
    rows = conn.execute(
        """select s.id, s.slug, s.name, s.homepage_url, s.access_method, s.access_allowed,
                  ss.enabled, ss.next_run_at,
                  array(select r.id::text from public.refresh_requests r
                        where r.source_id = s.id and r.status = 'pending'
                        order by r.requested_at) as request_ids
           from public.sources s
           join public.sync_schedules ss on ss.source_id = s.id
           where not s.is_sample and (%(only)s::text is null or s.slug = %(only)s)
           order by s.slug""",
        {"only": only},
    ).fetchall()

    due: list[DueSource] = []
    for row in rows:
        requests = [str(request) for request in row["request_ids"]]  # type: ignore[attr-defined]
        next_run = row["next_run_at"]
        scheduled = bool(row["enabled"]) and (
            next_run is None or (isinstance(next_run, datetime) and next_run <= now)
        )
        reason: Literal["schedule", "request", "forced"] | None = (
            "forced"
            if force and only
            else "request"
            if requests
            else "schedule"
            if scheduled
            else None
        )
        if reason is None:
            continue
        due.append(
            DueSource(
                source_id=str(row["id"]),
                slug=str(row["slug"]),
                name=str(row["name"]),
                homepage_url=row["homepage_url"] if isinstance(row["homepage_url"], str) else None,
                access_method=str(row["access_method"]),
                access_allowed=bool(row["access_allowed"]),
                reason=reason,
                request_ids=requests,
            )
        )
    return due


def raise_manual_reminder(conn: psycopg.Connection[dict[str, object]], source: DueSource) -> None:
    """Adds a review item asking for a manual refresh (once), and moves the schedule on."""
    already_open = conn.execute(
        """select 1 from public.data_quality_issues
           where issue_code = 'manual_refresh_due' and entity_table = 'sources'
             and entity_id = %s and status = 'open'""",
        (source.source_id,),
    ).fetchone()
    if already_open is None:
        where = f" from {source.homepage_url}" if source.homepage_url else ""
        conn.execute(
            """insert into public.data_quality_issues
                 (entity_table, entity_id, issue_code, severity, message, details)
               values ('sources', %s, 'manual_refresh_due', 'info', %s, %s)""",
            (
                source.source_id,
                f"Time to check {source.name} for a newer version. Its terms rule out automated "
                f"collection, so download it by hand{where} and run the ingest command.",
                json.dumps({"slug": source.slug, "reason": source.reason}),
            ),
        )
    # The open reminder now carries the job; don't flag it again tomorrow.
    conn.execute(
        """update public.sync_schedules
           set last_attempt_at = now(), next_run_at = now() + make_interval(days => interval_days)
           where source_id = %s""",
        (source.source_id,),
    )
    if source.request_ids:
        conn.execute(
            """update public.refresh_requests
               set status = 'handled', handled_at = now(),
                   outcome = 'Needs a manual download; a reminder is in the review queue.'
               where id = any(%s::uuid[])""",
            (source.request_ids,),
        )


def run_sync(
    database_url: str,
    trigger: Trigger,
    triggered_by: str,
    *,
    now: Callable[[], datetime],
    only: str | None = None,
    force: bool = False,
    collectors: Mapping[str, AutomatedCollector] | None = None,
    registry: Mapping[str, SourceDefinition] | None = None,
) -> SyncSummary:
    available = COLLECTORS if collectors is None else collectors
    known = SOURCES if registry is None else registry
    started = now()
    summary = SyncSummary(checked_at=started.isoformat())

    with connect(database_url) as conn:
        # Every registered source exists in the database with its current
        # access decision, so a newly added one is due straight away.
        for definition in known.values():
            register_source(conn, definition)
        due = find_due(conn, started, only=only, force=force)
        conn.commit()

    for source in due:
        summary.due.append(source.slug)
        if source.slug not in known:
            summary.failures.append(f"{source.slug}: not in the source registry.")
            continue
        if source.is_manual or not source.access_allowed:
            with connect(database_url) as conn:
                raise_manual_reminder(conn, source)
            summary.manual.append(
                ManualReminder(source.slug, source.name, source.homepage_url, source.reason)
            )
            continue
        collector = available.get(source.slug)
        if collector is None:
            summary.failures.append(f"{source.slug}: no automated collector exists.")
            continue
        run_trigger: Trigger = "admin_request" if source.reason == "request" else trigger
        try:
            outcome = collector.refresh(database_url, run_trigger, triggered_by)
        except Exception as error:  # one source failing mustn't stop the others
            summary.failures.append(f"{source.slug}: {error}")
            continue
        summary.ran.append(source.slug)
        with connect(database_url) as conn:
            settle_reminders(conn, source.source_id, outcome)

    with connect(database_url) as conn:
        conn.execute(
            """insert into public.sync_checks (trigger, sources_due, sources_run, manual_due, failures)
               values (%s, %s, %s, %s, %s)""",
            (
                trigger,
                len(summary.due),
                len(summary.ran),
                len(summary.manual),
                len(summary.failures),
            ),
        )
    return summary


def write_summary(summary: SyncSummary, path: Path) -> None:
    path.write_text(summary.to_json() + "\n", encoding="utf-8")
