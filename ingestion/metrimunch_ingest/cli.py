"""Command line entry point.

    python -m metrimunch_ingest run gyg-nutrition-guide --file downloads/guide.pdf --url https://...
    python -m metrimunch_ingest import-prices prices/gyg-melbourne.csv
    python -m metrimunch_ingest sources

The database is taken from METRIMUNCH_DATABASE_URL and never defaulted, so a
run can't write to the wrong database by accident.
"""

from __future__ import annotations

import argparse
import logging
import os
import sys
from pathlib import Path

from metrimunch_ingest.adapters.base import MenuAdapter, NotThisSourceError
from metrimunch_ingest.adapters.gyg.adapter import GygNutritionAdapter
from metrimunch_ingest.adapters.zambrero.adapter import ZambreroNutritionAdapter
from metrimunch_ingest.discovery import NoUsableDocumentError, select_latest
from metrimunch_ingest.load.runs import RunAlreadyActiveError, connect
from metrimunch_ingest.pipeline import OlderThanCurrentError, run_menu_source
from metrimunch_ingest.prices import import_price_csv
from metrimunch_ingest.sources import SOURCES

MENU_ADAPTERS: dict[str, MenuAdapter] = {
    adapter.source.slug: adapter for adapter in (GygNutritionAdapter(), ZambreroNutritionAdapter())
}


def main(argv: list[str] | None = None) -> int:
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    parser = argparse.ArgumentParser(prog="metrimunch-ingest")
    commands = parser.add_subparsers(dest="command", required=True)

    run = commands.add_parser("run", help="Ingest a downloaded nutrition document.")
    run.add_argument("source", choices=sorted(MENU_ADAPTERS))
    run.add_argument(
        "--file",
        type=Path,
        action="append",
        required=True,
        help="A downloaded PDF. Give several and the newest Australian guide is used.",
    )
    run.add_argument("--url", help="Where the PDF was downloaded from, recorded for provenance.")
    run.add_argument(
        "--force", action="store_true", help="Re-run even if this exact file was ingested."
    )

    prices = commands.add_parser(
        "import-prices", help="Import manually collected prices from a CSV."
    )
    prices.add_argument("file", type=Path)

    commands.add_parser("sources", help="List registered sources and how each may be accessed.")
    commands.add_parser("issues", help="List data-quality issues waiting for review.")

    args = parser.parse_args(argv)

    if args.command == "sources":
        for source in SOURCES.values():
            allowed = "allowed" if source.access_allowed else "NOT allowed"
            print(f"{source.slug}: {source.access_method}, {allowed}\n  {source.access_notes}\n")
        return 0

    database_url = os.environ.get("METRIMUNCH_DATABASE_URL")
    if not database_url:
        print("Set METRIMUNCH_DATABASE_URL to the database to write to.", file=sys.stderr)
        return 2

    if args.command == "issues":
        print_open_issues(database_url)
        return 0

    try:
        if args.command == "run":
            adapter = MENU_ADAPTERS[args.source]
            selection = select_latest(adapter, args.file)
            for warning in selection.warnings:
                print(f"warning: {warning}", file=sys.stderr)
            if len(args.file) > 1:
                print(f"Using {selection.chosen.path.name} ({selection.chosen.effective_date}).")
            summary = run_menu_source(
                database_url, adapter, selection.chosen.path, args.url, force=args.force
            )
            c = summary.counts
            print(
                f"{summary.status}: {summary.items_promoted} items promoted, {summary.items_rejected} rejected, "
                f"{summary.items_discontinued} discontinued; facts {c.new} new, {c.changed} changed, "
                f"{c.unchanged} unchanged; {summary.issues} issues for review (run {summary.run_id})"
            )
        else:
            result = import_price_csv(database_url, args.file)
            print(f"{result.recorded} prices recorded, {len(result.errors)} rows rejected")
            for error in result.errors:
                print(f"  {error}", file=sys.stderr)
            return 1 if result.errors else 0
    except (
        RunAlreadyActiveError,
        OlderThanCurrentError,
        NotThisSourceError,
        NoUsableDocumentError,
    ) as error:
        print(str(error), file=sys.stderr)
        return 3
    return 0


def print_open_issues(database_url: str) -> None:
    with connect(database_url) as conn:
        rows = conn.execute(
            """select s.slug, q.severity, q.issue_code, q.message,
                      concat_ws(' · ', q.details ->> 'variant', q.details ->> 'at') as at
               from public.data_quality_issues q
               join public.ingestion_runs r on r.id = q.run_id
               join public.sources s on s.id = r.source_id
               where q.status = 'open'
               order by s.slug, q.severity, q.issue_code"""
        ).fetchall()
    if not rows:
        print("No open issues.")
    for row in rows:
        print(f"{row['slug']}  {row['severity']:<7} {row['issue_code']:<24} {row['at'] or ''}")
        print(f"    {row['message']}")
