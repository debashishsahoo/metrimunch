"""Staging: every parsed record is saved with its validation result before anything is promoted."""

from __future__ import annotations

import json
from dataclasses import asdict

import psycopg

from metrimunch_ingest.models import Record
from metrimunch_ingest.validate.nutrition_rules import Issue


def stage_record(
    conn: psycopg.Connection[dict[str, object]],
    run_id: str,
    record_type: str,
    natural_key: str,
    record: Record,
    issues: list[Issue],
    *,
    promotable: bool,
) -> str:
    """Saves one record exactly as read, with its issues, and whether any of it may be promoted."""
    row = conn.execute(
        """insert into public.staging_records (run_id, record_type, natural_key, payload, status,
                                               validation_errors)
           values (%s, %s, %s, %s, %s, %s) returning id""",
        (
            run_id,
            record_type,
            natural_key,
            record.model_dump_json(),
            "valid" if promotable else "invalid",
            json.dumps([asdict(issue) for issue in issues]),
        ),
    ).fetchone()
    assert row is not None
    staging_id = str(row["id"])
    for issue in issues:
        record_issue(conn, run_id, issue, staging_id)
    return staging_id


def record_issue(
    conn: psycopg.Connection[dict[str, object]],
    run_id: str,
    issue: Issue,
    staging_id: str | None = None,
) -> None:
    conn.execute(
        """insert into public.data_quality_issues (run_id, staging_record_id, issue_code, severity, message,
                                                   details)
           values (%s, %s, %s, %s, %s, %s)""",
        (run_id, staging_id, issue.code, issue.severity, issue.message, json.dumps(issue.details)),
    )


def mark_promoted(conn: psycopg.Connection[dict[str, object]], staging_ids: list[str]) -> None:
    conn.execute(
        "update public.staging_records set status = 'promoted' where id = any(%s::uuid[])",
        (staging_ids,),
    )


def previous_natural_keys(
    conn: psycopg.Connection[dict[str, object]],
    source_id: str,
    record_type: str,
    current_run_id: str,
) -> set[str]:
    """Keys promoted by the last successful run of this source, to spot items that disappeared."""
    rows = conn.execute(
        """select s.natural_key from public.staging_records s
           where s.record_type = %s and s.status = 'promoted' and s.run_id = (
             select r.id from public.ingestion_runs r
             where r.source_id = %s and r.status = 'succeeded' and r.id <> %s
             order by r.finished_at desc limit 1)""",
        (record_type, source_id, current_run_id),
    ).fetchall()
    return {str(row["natural_key"]) for row in rows}
