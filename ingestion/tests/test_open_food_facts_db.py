"""The Open Food Facts collector against the local database, with a fake client."""

from __future__ import annotations

from collections.abc import Iterator
from dataclasses import replace
from typing import Any

import psycopg
import pytest
from conftest import remove_source
from test_open_food_facts import yoghurt

from metrimunch_ingest.adapters.open_food_facts.collector import Listed, OpenFoodFactsCollector
from metrimunch_ingest.sources import OPEN_FOOD_FACTS

pytestmark = pytest.mark.database

Conn = psycopg.Connection[dict[str, object]]
BARCODE = "9300000000017"


class FakeClient:
    """Answers product reads from a dict; counts requests like the real one."""

    def __init__(self, products: dict[str, dict[str, Any]]) -> None:
        self.products = products
        self.requests_made = 0

    def product(self, barcode: str) -> dict[str, Any] | None:
        self.requests_made += 1
        return self.products.get(barcode)


@pytest.fixture
def brand(db: Conn, unique_slug: str) -> Iterator[str]:
    name = f"Brand {unique_slug}"
    yield name
    db.execute(
        "delete from public.products where brand_id in (select id from public.brands where name = %s)",
        (name,),
    )
    db.execute("delete from public.brands where name = %s", (name,))
    db.execute("delete from public.product_barcodes where gtin = %s", (BARCODE,))


@pytest.fixture
def source_slug(db: Conn, unique_slug: str) -> Iterator[str]:
    yield unique_slug
    db.execute(
        "delete from public.data_quality_issues where run_id in (select r.id from public.ingestion_runs r join public.sources s on s.id = r.source_id where s.slug = %s)",
        (unique_slug,),
    )
    db.execute(
        "delete from public.nutrition_profiles where source_document_id in (select d.id from public.source_documents d join public.sources s on s.id = d.source_id where s.slug = %s)",
        (unique_slug,),
    )
    db.execute(
        "update public.alcohol_attributes set abv_source_document_id = null where abv_source_document_id in (select d.id from public.source_documents d join public.sources s on s.id = d.source_id where s.slug = %s)",
        (unique_slug,),
    )
    remove_source(db, unique_slug, None)


def collector(
    source_slug: str, products: dict[str, dict[str, Any]], listed: list[Listed]
) -> OpenFoodFactsCollector:
    return OpenFoodFactsCollector(
        client=FakeClient(products),  # type: ignore[arg-type]
        listed=listed,
        source=replace(OPEN_FOOD_FACTS, slug=source_slug),
    )


def current_protein(db: Conn) -> list[float]:
    rows = db.execute(
        """select n.protein_g from public.nutrition_profiles n
           join public.product_barcodes b on true
           join public.product_variants v on v.id = b.variant_id and v.product_id = n.product_id
           where b.gtin = %s and n.valid_to is null""",
        (BARCODE,),
    ).fetchall()
    return [float(row["protein_g"]) for row in rows]  # type: ignore[arg-type]


def test_imports_then_skips_then_updates_keeping_history(
    database_url: str, db: Conn, brand: str, source_slug: str
) -> None:
    listed = [Listed(BARCODE, "high-protein-yoghurt")]
    first = collector(source_slug, {BARCODE: yoghurt(brands=brand)}, listed)
    assert "1 new" in first.refresh(database_url, "manual", "test")
    assert current_protein(db) == [9.4]
    source = db.execute(
        "select attribution, access_method from public.sources where slug = %s", (source_slug,)
    ).fetchone()
    assert source is not None
    assert "ODbL" in str(source["attribution"])
    assert source["access_method"] == "api"

    again = collector(source_slug, {BARCODE: yoghurt(brands=brand)}, listed)
    assert "1 unchanged" in again.refresh(database_url, "manual", "test")

    edited = yoghurt(brands=brand)
    edited["nutriments"] = {**edited["nutriments"], "proteins_100g": 10.1}
    changed = collector(source_slug, {BARCODE: edited}, listed)
    assert "1 changed" in changed.refresh(database_url, "manual", "test")
    assert current_protein(db) == [10.1]

    closed = db.execute(
        """select count(*) as n from public.nutrition_profiles n
           join public.products p on p.id = n.product_id join public.brands b on b.id = p.brand_id
           where b.name = %s and n.valid_to is not null""",
        (brand,),
    ).fetchone()
    assert closed is not None and closed["n"] == 1


def test_reports_missing_and_unusable_products_without_loading_them(
    database_url: str, db: Conn, brand: str, source_slug: str
) -> None:
    listed = [Listed("9300000000024", "yoghurt"), Listed(BARCODE, "yoghurt")]
    broken = yoghurt(brands=brand, quantity="a big tub")
    outcome = collector(source_slug, {BARCODE: broken}, listed).refresh(
        database_url, "manual", "test"
    )
    assert "2 not imported" in outcome
    codes = db.execute(
        """select q.issue_code from public.data_quality_issues q
           join public.ingestion_runs r on r.id = q.run_id join public.sources s on s.id = r.source_id
           where s.slug = %s order by q.issue_code""",
        (source_slug,),
    ).fetchall()
    assert [row["issue_code"] for row in codes] == ["not_found", "unusable_record"]
