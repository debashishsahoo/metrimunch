"""The Open Food Facts collector: refreshes a curated list of products.

Only barcodes listed in ingestion/data/open_food_facts.csv are read, so the
catalog grows deliberately and a run makes a known, small number of requests.
"""

from __future__ import annotations

import csv
from dataclasses import dataclass
from pathlib import Path
from typing import Literal

import psycopg

from metrimunch_ingest.adapters.open_food_facts.client import OpenFoodFactsClient
from metrimunch_ingest.adapters.open_food_facts.load import load_product
from metrimunch_ingest.adapters.open_food_facts.mapping import (
    CATEGORIES,
    UnusableProductError,
    map_product,
)
from metrimunch_ingest.load import runs
from metrimunch_ingest.load.staging import record_issue
from metrimunch_ingest.models import Trigger
from metrimunch_ingest.retry import AccessRefusedError
from metrimunch_ingest.sources import OPEN_FOOD_FACTS, SourceDefinition
from metrimunch_ingest.validate.nutrition_rules import Issue, check_fact

Conn = psycopg.Connection[dict[str, object]]
CURATED_LIST = Path(__file__).resolve().parents[3] / "data" / "open_food_facts.csv"


@dataclass(frozen=True)
class Listed:
    barcode: str
    category: str


def read_curated_list(path: Path = CURATED_LIST) -> list[Listed]:
    with path.open(newline="", encoding="utf-8") as file:
        rows = list(csv.DictReader(file))
    listed: list[Listed] = []
    for line, row in enumerate(rows, start=2):
        barcode, category = row["barcode"].strip(), row["category"].strip()
        if not barcode.isdigit() or len(barcode) not in (8, 12, 13, 14):
            raise ValueError(f"{path.name} line {line}: {barcode!r} isn't a barcode.")
        if category not in CATEGORIES:
            raise ValueError(f"{path.name} line {line}: unknown category {category!r}.")
        listed.append(Listed(barcode, category))
    return listed


class OpenFoodFactsCollector:
    def __init__(
        self,
        client: OpenFoodFactsClient | None = None,
        listed: list[Listed] | None = None,
        source: SourceDefinition = OPEN_FOOD_FACTS,
    ) -> None:
        self._client = client or OpenFoodFactsClient()
        self._listed = listed
        self.source = source

    def refresh(self, database_url: str, trigger: Trigger, triggered_by: str) -> str:
        listed = self._listed if self._listed is not None else read_curated_list()
        with runs.connect(database_url) as conn:
            source_id, _ = runs.register_source(conn, self.source)
            run_id = runs.start_run(conn, source_id, trigger, triggered_by)
            # Every listed product is checked again now, so earlier findings are
            # settled; anything still wrong is raised afresh by this run.
            conn.execute(
                """update public.data_quality_issues
                   set status = 'resolved', resolved_at = now(),
                       resolution_note = 'Re-checked by run ' || %s
                   where status = 'open' and run_id in (
                     select id from public.ingestion_runs where source_id = %s and id <> %s)""",
                (run_id, source_id, run_id),
            )
            conn.commit()
            context = runs.RunContext(run_id=run_id, source_id=source_id, vendor_id=None)
            try:
                for item in listed:
                    self._refresh_one(conn, context, item)
            except AccessRefusedError as error:
                conn.rollback()
                runs.finish_run(conn, context, "failed", f"Refused by Open Food Facts: {error}")
                conn.commit()
                raise
            conn.execute(
                "update public.ingestion_runs set requests_made = %s where id = %s",
                (self._client.requests_made, run_id),
            )
            runs.finish_run(conn, context, "succeeded")
        c = context.counts
        return (
            f"Open Food Facts: {c.checked} checked, {c.new} new, {c.changed} changed, "
            f"{c.unchanged} unchanged, {c.rejected} not imported."
        )

    def _refresh_one(
        self,
        conn: Conn,
        context: runs.RunContext,
        item: Listed,
    ) -> None:
        counts = context.counts
        counts.checked += 1
        product = self._client.product(item.barcode)
        if product is None:
            counts.rejected += 1
            self._issue(
                conn,
                context,
                item,
                "not_found",
                "error",
                "Open Food Facts has no product with this barcode.",
            )
            return
        try:
            record = map_product(product, item.category)
        except UnusableProductError as error:
            counts.rejected += 1
            self._issue(conn, context, item, "unusable_record", "error", str(error))
            return

        problems = [issue for fact in record.facts for issue in check_fact(fact)]
        for problem in problems:
            record_issue(
                conn,
                context.run_id,
                Issue(
                    problem.code,
                    problem.severity,
                    problem.message,
                    {**problem.details, "barcode": item.barcode},
                ),
            )
        if any(problem.severity == "error" for problem in problems):
            counts.rejected += 1
            return

        # Each product is committed on its own: one failing can't undo the others,
        # and a long run never holds locks on rows other jobs need.
        with conn.transaction():
            outcome = load_product(conn, context.source_id, context.run_id, record)
        conn.commit()
        if outcome == "new":
            counts.new += 1
        elif outcome == "changed":
            counts.changed += 1
        else:
            counts.unchanged += 1

    @staticmethod
    def _issue(
        conn: Conn,
        context: runs.RunContext,
        item: Listed,
        code: str,
        severity: Literal["error", "warning"],
        message: str,
    ) -> None:
        record_issue(
            conn,
            context.run_id,
            Issue(
                code,
                "error" if severity == "error" else "warning",
                message,
                {"barcode": item.barcode, "at": f"barcode {item.barcode}"},
            ),
        )
