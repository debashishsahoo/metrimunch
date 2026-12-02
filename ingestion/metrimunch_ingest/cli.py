"""Command line entry point.

    python -m metrimunch_ingest run gyg-nutrition-guide --file downloads/guide.pdf --url https://...
    python -m metrimunch_ingest import-prices prices/gyg-melbourne.csv
    python -m metrimunch_ingest import-ordering-prices gyg downloads/gyg-ordering-260-flinders.json
    python -m metrimunch_ingest sources
    python -m metrimunch_ingest sync --summary sync-summary.json

The database is taken from METRIMUNCH_DATABASE_URL and never defaulted, so a
run can't write to the wrong database by accident.
"""

from __future__ import annotations

import argparse
import logging
import os
import sys
from datetime import UTC, datetime
from pathlib import Path

from metrimunch_ingest.adapters.base import MenuAdapter, NotThisSourceError
from metrimunch_ingest.adapters.grilld.adapter import GrilldOrderingAdapter
from metrimunch_ingest.adapters.grilld.importer import import_grilld_ordering
from metrimunch_ingest.adapters.gyg.adapter import GygNutritionAdapter
from metrimunch_ingest.adapters.gyg_ordering.importer import import_gyg_ordering
from metrimunch_ingest.adapters.madmex.adapter import MadMexCalculatorAdapter
from metrimunch_ingest.adapters.madmex.ordering import import_madmex_ordering
from metrimunch_ingest.adapters.open_food_facts.client import OpenFoodFactsClient
from metrimunch_ingest.adapters.subway.adapter import SubwayNutritionAdapter
from metrimunch_ingest.adapters.subway_ordering.importer import import_subway_ordering
from metrimunch_ingest.adapters.zambrero.adapter import ZambreroNutritionAdapter
from metrimunch_ingest.adapters.zambrero.ordering import import_zambrero_ordering
from metrimunch_ingest.discovery import NoUsableDocumentError, select_latest
from metrimunch_ingest.load.runs import RunAlreadyActiveError, connect
from metrimunch_ingest.pipeline import OlderThanCurrentError, run_menu_source
from metrimunch_ingest.prices import import_price_csv
from metrimunch_ingest.sources import MANUAL_PRICES, PRICE_SOURCE_TYPES, SOURCES
from metrimunch_ingest.sync import run_sync, write_summary
from metrimunch_ingest.withdraw import UnknownSourceError, withdraw_source

# Chain -> importer for its ordering-site snapshots (captured with capture/<chain>-ordering.js).
ORDERING_IMPORTS = {
    "gyg": import_gyg_ordering,
    "subway": import_subway_ordering,
    "grilld": import_grilld_ordering,
    "madmex": import_madmex_ordering,
    "zambrero": import_zambrero_ordering,
}

MENU_ADAPTERS: dict[str, MenuAdapter] = {
    adapter.source.slug: adapter
    for adapter in (
        GygNutritionAdapter(),
        ZambreroNutritionAdapter(),
        SubwayNutritionAdapter(),
        MadMexCalculatorAdapter(),
        GrilldOrderingAdapter(),
    )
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
    run.add_argument(
        "--ordering",
        type=Path,
        help="GYG only: an ordering-site snapshot, to add the changes it offers (leave out, extra serve, add).",
    )

    prices = commands.add_parser(
        "import-prices", help="Import manually collected prices from a CSV."
    )
    prices.add_argument("file", type=Path)
    prices.add_argument(
        "--source",
        default=MANUAL_PRICES.slug,
        choices=[
            slug for slug, source in SOURCES.items() if source.source_type in PRICE_SOURCE_TYPES
        ],
        help="Where the prices were read (default: recorded by hand).",
    )

    ordering = commands.add_parser(
        "import-ordering-prices",
        help="Import one store's prices from an ordering-site snapshot (see capture/).",
    )
    ordering.add_argument("chain", choices=sorted(ORDERING_IMPORTS))
    ordering.add_argument("file", type=Path)

    sync = commands.add_parser(
        "sync", help="Refresh every source that's due, or flag it for a manual refresh."
    )
    sync.add_argument("--source", help="Only this source (by slug).")
    sync.add_argument(
        "--force", action="store_true", help="With --source: treat it as due even if it isn't."
    )
    sync.add_argument(
        "--trigger",
        choices=["schedule", "manual"],
        default="manual",
        help="How this sync was started; the scheduled workflow passes 'schedule'.",
    )
    sync.add_argument("--summary", type=Path, help="Write a JSON summary here (used by CI).")

    candidates = commands.add_parser(
        "off-candidates",
        help="List Open Food Facts products in a category sold in Australia, to choose from.",
    )
    candidates.add_argument("category", help="An Open Food Facts category, e.g. yogurts or beers.")

    withdraw = commands.add_parser(
        "withdraw",
        help="Take a source's data out of the app (kept for history) and pause its schedule.",
    )
    withdraw.add_argument("source", help="The source's slug, e.g. subway-nutrition-guide.")
    withdraw.add_argument("--reason", required=True, help="Why, recorded on the schedule.")

    commands.add_parser("sources", help="List registered sources and how each may be accessed.")
    commands.add_parser("issues", help="List data-quality issues waiting for review.")

    args = parser.parse_args(argv)

    if args.command == "sources":
        for source in SOURCES.values():
            allowed = "allowed" if source.access_allowed else "NOT allowed"
            print(f"{source.slug}: {source.access_method}, {allowed}\n  {source.access_notes}\n")
        return 0

    if args.command == "off-candidates":
        print_candidates(args.category)
        return 0

    database_url = os.environ.get("METRIMUNCH_DATABASE_URL")
    if not database_url:
        print("Set METRIMUNCH_DATABASE_URL to the database to write to.", file=sys.stderr)
        return 2

    if args.command == "issues":
        print_open_issues(database_url)
        return 0

    if args.command == "sync":
        return run_sync_command(database_url, args)

    if args.command == "import-ordering-prices":
        result, mapping = ORDERING_IMPORTS[args.chain](database_url, args.file)
        print(
            f"{result.recorded} prices recorded, {len(result.errors)} rejected, "
            f"{len(mapping.unmatched)} not on the ordering menu"
        )
        for line in mapping.unmatched:
            print(f"  unmatched {line}")
        for error in result.errors:
            print(f"  {error}", file=sys.stderr)
        return 1 if result.errors else 0

    if args.command == "withdraw":
        try:
            withdrawal = withdraw_source(
                database_url, args.source, args.reason, datetime.now(UTC).date()
            )
        except UnknownSourceError as unknown:
            print(str(unknown), file=sys.stderr)
            return 2
        print(
            f"Withdrawn: {withdrawal.menu_items} menu items and {withdrawal.products} products hidden; "
            "schedule paused. Run the ingest again by hand to restore."
        )
        return 0

    try:
        if args.command == "run":
            adapter = MENU_ADAPTERS[args.source]
            if args.ordering is not None:
                if not isinstance(adapter, GygNutritionAdapter):
                    print("--ordering is only for gyg-nutrition-guide.", file=sys.stderr)
                    return 2
                adapter = GygNutritionAdapter(ordering=args.ordering)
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
            result = import_price_csv(database_url, args.file, SOURCES[args.source])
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


def print_candidates(category: str) -> None:
    """Australian-registered barcodes (GS1 prefixes 930-939) only, so imports are local products."""
    for hit in OpenFoodFactsClient().search(category, "australia"):
        code = str(hit.get("code") or "")
        if not code.startswith("93") or len(code) != 13:
            continue
        brands = hit.get("brands")
        brand = brands[0] if isinstance(brands, list) and brands else str(brands or "?")
        print(
            f"{code}  {brand.removeprefix('xx:')[:24]:<24}  {str(hit.get('product_name') or '')[:44]:<44}"
            f"  {hit.get('quantity') or '?'}"
        )


def run_sync_command(database_url: str, args: argparse.Namespace) -> int:
    if args.force and not args.source:
        print("--force needs --source, so a forced run is always deliberate.", file=sys.stderr)
        return 2
    # GitHub sets these; locally the run is attributed to the CLI.
    triggered_by = (
        f"github-actions run {os.environ['GITHUB_RUN_ID']}"
        if "GITHUB_RUN_ID" in os.environ
        else "cli"
    )
    summary = run_sync(
        database_url,
        args.trigger,
        triggered_by,
        now=lambda: datetime.now(UTC),
        only=args.source,
        force=args.force,
    )
    if args.summary:
        write_summary(summary, args.summary)
    print(
        f"{len(summary.due)} due: {len(summary.ran)} refreshed, "
        f"{len(summary.manual)} need a manual download, {len(summary.failures)} failed."
    )
    for reminder in summary.manual:
        print(f"  manual: {reminder.slug} ({reminder.reason})")
    for failure in summary.failures:
        print(f"  failed: {failure}", file=sys.stderr)
    return 1 if summary.failures else 0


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
