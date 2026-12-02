"""Runs one menu source end to end: read, stage, validate, promote.

Promotion happens in a single transaction. If anything fails, the live
catalog is left exactly as it was and the run is recorded as failed.
"""

from __future__ import annotations

import logging
from dataclasses import dataclass
from pathlib import Path
from typing import Literal

import psycopg

from metrimunch_ingest.adapters.base import MenuAdapter
from metrimunch_ingest.load import menu_promotion, runs, staging
from metrimunch_ingest.models import MenuItem
from metrimunch_ingest.validate.menu_rules import check_menu_item, without_failed_builds

log = logging.getLogger(__name__)

Trigger = Literal["schedule", "manual", "admin_request"]


class OlderThanCurrentError(Exception):
    """The document predates the one already in use; ingesting it would roll data back."""


@dataclass(frozen=True)
class RunSummary:
    run_id: str
    status: Literal["succeeded", "failed", "skipped_unchanged"]
    counts: runs.RunCounts
    items_promoted: int
    items_rejected: int
    items_discontinued: int
    issues: int


def run_menu_source(
    database_url: str,
    adapter: MenuAdapter,
    pdf_path: Path,
    url: str | None,
    *,
    trigger: Trigger = "manual",
    triggered_by: str = "cli",
    force: bool = False,
) -> RunSummary:
    with runs.connect(database_url) as conn:
        source_id, vendor_id = runs.register_source(conn, adapter.source)
        run_id = runs.start_run(conn, source_id, trigger, triggered_by)
        conn.commit()  # The run is visible (and locks the source) even if what follows fails.
        context = runs.RunContext(run_id=run_id, source_id=source_id, vendor_id=vendor_id)

        try:
            summary = _run(conn, adapter, context, pdf_path, url, force)
            conn.commit()
            return summary
        except Exception as error:
            conn.rollback()
            runs.forget_rolled_back_document(conn, context)
            runs.finish_run(conn, context, "failed", error=f"{type(error).__name__}: {error}")
            conn.commit()
            log.exception("Run %s failed; the live catalog was not changed.", run_id)
            raise


def _run(
    conn: psycopg.Connection[dict[str, object]],
    adapter: MenuAdapter,
    context: runs.RunContext,
    pdf_path: Path,
    url: str | None,
    force: bool,
) -> RunSummary:
    result = adapter.read(pdf_path, url)
    menu = result.document

    _refuse_older_document(conn, context.source_id, menu.document.effective_date, force)
    context.document_id, already_ingested = runs.register_document(
        conn, context.source_id, menu.document
    )
    if already_ingested and not force:
        runs.log_event(
            conn, context.run_id, "info", "Document unchanged since the last successful run."
        )
        runs.finish_run(conn, context, "skipped_unchanged")
        return RunSummary(context.run_id, "skipped_unchanged", context.counts, 0, 0, 0, 0)

    for issue in result.issues:
        staging.record_issue(conn, context.run_id, issue)

    issue_count = len(result.issues)
    promotable: list[tuple[MenuItem, str]] = []
    for item in menu.items:
        item_issues = check_menu_item(item)
        issue_count += len(item_issues)
        quarantined = without_failed_builds(item, item_issues)
        context.counts.rejected += quarantined.withheld
        staging_id = staging.stage_record(
            conn,
            context.run_id,
            "menu_item",
            item.slug,
            item,
            item_issues,
            promotable=quarantined.item is not None,
        )
        if quarantined.item is not None:
            promotable.append((quarantined.item, staging_id))

    valid_slugs = {item.slug for item, _ in promotable}
    previous = staging.previous_natural_keys(conn, context.source_id, "menu_item", context.run_id)

    with conn.transaction():
        assert context.vendor_id is not None
        component_ids = menu_promotion.promote_components(
            conn, context.vendor_id, list(menu.components)
        )
        # Sections are shown in the order the document first lists them.
        section_order = {
            slug: position
            for position, slug in enumerate(dict.fromkeys(i.category_slug for i in menu.items))
        }
        for item, _ in promotable:
            menu_promotion.promote_item(
                conn, context, item, component_ids, section_order[item.category_slug]
            )
        # Rejected items are not "missing": keep showing their last good version.
        rejected = {item.slug for item in menu.items} - valid_slugs
        discontinued = menu_promotion.discontinue_missing(
            conn, context.vendor_id, previous - rejected, valid_slugs
        )
        runs.make_current(conn, context.source_id, context.document_id)
        staging.mark_promoted(conn, [staging_id for _, staging_id in promotable])
        runs.finish_run(conn, context, "succeeded")

    return RunSummary(
        context.run_id,
        "succeeded",
        context.counts,
        len(promotable),
        len(menu.items) - len(promotable),
        discontinued,
        issue_count,
    )


def _refuse_older_document(
    conn: psycopg.Connection[dict[str, object]], source_id: str, effective_date: object, force: bool
) -> None:
    current = conn.execute(
        "select effective_date from public.source_documents where source_id = %s and is_current",
        (source_id,),
    ).fetchone()
    if force or current is None or current["effective_date"] is None or effective_date is None:
        return
    if effective_date < current["effective_date"]:  # type: ignore[operator]
        raise OlderThanCurrentError(
            f"This document is dated {effective_date}, older than the current one "
            f"({current['effective_date']}). Use --force only if the newer document was wrong."
        )
