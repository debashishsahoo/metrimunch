"""Bookkeeping for ingestion runs: the source registry, documents, and run status."""

from __future__ import annotations

import json
from dataclasses import dataclass, field
from datetime import UTC, datetime
from typing import Literal

import psycopg
from psycopg.rows import dict_row

from metrimunch_ingest.models import DocumentInfo
from metrimunch_ingest.sources import SourceDefinition

# Real runs take seconds; anything older than this is treated as a crashed run.
ABANDONED_AFTER = "2 hours"


class RunAlreadyActiveError(Exception):
    """Another run of the same source hasn't finished."""


@dataclass
class RunCounts:
    checked: int = 0
    new: int = 0
    changed: int = 0
    unchanged: int = 0
    rejected: int = 0


@dataclass
class RunContext:
    run_id: str
    source_id: str
    vendor_id: str | None
    document_id: str | None = None
    counts: RunCounts = field(default_factory=RunCounts)


def connect(database_url: str) -> psycopg.Connection[dict[str, object]]:
    return psycopg.connect(database_url, row_factory=dict_row)


def register_source(
    conn: psycopg.Connection[dict[str, object]], source: SourceDefinition
) -> tuple[str, str | None]:
    """Creates or updates the source (and its vendor) so the app shows the current access decision."""
    vendor_id = None
    if source.vendor is not None:
        vendor = source.vendor
        row = conn.execute(
            """insert into public.vendors (slug, name, vendor_type, website_url)
               values (%s, %s, %s, %s)
               on conflict (slug) do update set name = excluded.name, website_url = excluded.website_url
               returning id""",
            (vendor.slug, vendor.name, vendor.vendor_type, vendor.website),
        ).fetchone()
        assert row is not None
        vendor_id = str(row["id"])

    reviewed_at = (
        datetime.combine(source.terms_reviewed_on, datetime.min.time(), tzinfo=UTC)
        if source.terms_reviewed_on
        else None
    )
    row = conn.execute(
        """insert into public.sources (slug, name, source_type, vendor_id, homepage_url, access_method,
                                       access_allowed, terms_url, terms_reviewed_at, access_notes,
                                       attribution)
           values (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
           on conflict (slug) do update set
             name = excluded.name, source_type = excluded.source_type, vendor_id = excluded.vendor_id,
             homepage_url = excluded.homepage_url, access_method = excluded.access_method,
             access_allowed = excluded.access_allowed, terms_url = excluded.terms_url,
             terms_reviewed_at = excluded.terms_reviewed_at, access_notes = excluded.access_notes,
             attribution = excluded.attribution
           returning id""",
        (
            source.slug,
            source.name,
            source.source_type,
            vendor_id,
            source.homepage_url or None,
            source.access_method,
            source.access_allowed,
            source.terms_url,
            reviewed_at,
            source.access_notes,
            source.attribution,
        ),
    ).fetchone()
    assert row is not None
    source_id = str(row["id"])

    conn.execute(
        """insert into public.sync_schedules (source_id, interval_days)
           values (%s, %s) on conflict (source_id) do nothing""",
        (source_id, source.refresh_interval_days),
    )
    return source_id, vendor_id


def start_run(
    conn: psycopg.Connection[dict[str, object]],
    source_id: str,
    trigger: Literal["schedule", "manual", "admin_request"],
    triggered_by: str,
) -> str:
    # A run left "running" for hours belongs to a process that died; release its lock.
    conn.execute(
        """update public.ingestion_runs
           set status = 'failed', finished_at = now(), error_summary = 'Abandoned: never finished.'
           where source_id = %s and status = 'running' and started_at < now() - %s::interval""",
        (source_id, ABANDONED_AFTER),
    )
    try:
        row = conn.execute(
            """insert into public.ingestion_runs (source_id, trigger, triggered_by)
               values (%s, %s, %s) returning id""",
            (source_id, trigger, triggered_by),
        ).fetchone()
    except psycopg.errors.UniqueViolation as error:
        raise RunAlreadyActiveError("A run for this source is already in progress.") from error
    assert row is not None
    conn.execute(
        "update public.sync_schedules set last_attempt_at = now() where source_id = %s",
        (source_id,),
    )
    return str(row["id"])


def register_document(
    conn: psycopg.Connection[dict[str, object]], source_id: str, document: DocumentInfo
) -> tuple[str, bool]:
    """Records the document; returns its id and whether this exact file was already ingested successfully."""
    existing = conn.execute(
        "select id from public.source_documents where source_id = %s and sha256 = %s",
        (source_id, document.sha256),
    ).fetchone()
    if existing is not None:
        already_done = conn.execute(
            """select 1 from public.ingestion_runs
               where source_document_id = %s and status = 'succeeded' limit 1""",
            (existing["id"],),
        ).fetchone()
        return str(existing["id"]), already_done is not None

    row = conn.execute(
        """insert into public.source_documents (source_id, url, title, effective_date, sha256, page_count,
                                                is_current)
           values (%s, %s, %s, %s, %s, %s, false) returning id""",
        (
            source_id,
            document.url,
            document.title,
            document.effective_date,
            document.sha256,
            document.page_count,
        ),
    ).fetchone()
    assert row is not None
    return str(row["id"]), False


def make_current(
    conn: psycopg.Connection[dict[str, object]], source_id: str, document_id: str
) -> None:
    """Marks this document as the source's current one and older ones as superseded by it."""
    conn.execute(
        """update public.source_documents set is_current = false, superseded_by = %s
           where source_id = %s and id <> %s and is_current""",
        (document_id, source_id, document_id),
    )
    conn.execute(
        "update public.source_documents set is_current = true where id = %s", (document_id,)
    )


def log_event(
    conn: psycopg.Connection[dict[str, object]],
    run_id: str,
    severity: Literal["error", "warning", "info"],
    message: str,
    details: dict[str, object] | None = None,
) -> None:
    conn.execute(
        "insert into public.ingestion_run_events (run_id, severity, message, details) values (%s, %s, %s, %s)",
        (run_id, severity, message, json.dumps(details) if details else None),
    )


def forget_rolled_back_document(
    conn: psycopg.Connection[dict[str, object]], context: RunContext
) -> None:
    """After a rollback, a document registered by the failed run no longer exists; stop referring to it."""
    if context.document_id is None:
        return
    still_there = conn.execute(
        "select 1 from public.source_documents where id = %s", (context.document_id,)
    ).fetchone()
    if still_there is None:
        context.document_id = None


def finish_run(
    conn: psycopg.Connection[dict[str, object]],
    context: RunContext,
    status: Literal["succeeded", "failed", "skipped_unchanged"],
    error: str | None = None,
) -> None:
    counts = context.counts
    conn.execute(
        """update public.ingestion_runs set status = %s, finished_at = now(), source_document_id = %s,
             records_checked = %s, records_new = %s, records_changed = %s, records_unchanged = %s,
             records_rejected = %s, error_summary = %s
           where id = %s""",
        (
            status,
            context.document_id,
            counts.checked,
            counts.new,
            counts.changed,
            counts.unchanged,
            counts.rejected,
            error,
            context.run_id,
        ),
    )
    if status in ("succeeded", "skipped_unchanged"):
        # Either way the source was checked: the schedule moves on and any
        # reminder or request for it is settled.
        conn.execute(
            """update public.sync_schedules
               set last_success_at = now(), next_run_at = now() + make_interval(days => interval_days)
               where source_id = %s""",
            (context.source_id,),
        )
        settle_reminders(conn, context.source_id, f"Refreshed by run {context.run_id}.")


def settle_reminders(
    conn: psycopg.Connection[dict[str, object]], source_id: str, outcome: str
) -> None:
    """Closes the "manual refresh due" reminder and any pending request for a source."""
    conn.execute(
        """update public.data_quality_issues
           set status = 'resolved', resolved_at = now(), resolution_note = %s
           where issue_code = 'manual_refresh_due' and entity_table = 'sources'
             and entity_id = %s and status = 'open'""",
        (outcome, source_id),
    )
    conn.execute(
        """update public.refresh_requests set status = 'handled', handled_at = now(), outcome = %s
           where source_id = %s and status = 'pending'""",
        (outcome, source_id),
    )
