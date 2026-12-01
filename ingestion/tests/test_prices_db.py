"""Price sheet imports against the local database."""

from __future__ import annotations

from collections.abc import Iterator
from dataclasses import replace
from pathlib import Path

import psycopg
import pytest
from conftest import remove_source

from metrimunch_ingest.prices import import_price_csv
from metrimunch_ingest.sources import MANUAL_PRICES, SourceDefinition

pytestmark = pytest.mark.database

Conn = psycopg.Connection[dict[str, object]]
HEADER = (
    "vendor_slug,location_external_id,location_name,suburb,state,postcode,subject_kind,subject_path,"
    "channel,price_aud,is_promotion,promotion_label,observed_on,source_url,note\n"
)


@pytest.fixture
def vendor(db: Conn, unique_slug: str) -> Iterator[str]:
    """A throwaway restaurant with one item (bowl/regular) to price."""
    v = db.execute(
        "insert into public.vendors (slug, name, vendor_type) values (%s, 'Test', 'restaurant_chain') returning id",
        (unique_slug,),
    ).fetchone()
    assert v is not None
    item = db.execute(
        "insert into public.menu_items (vendor_id, slug, name) values (%s, 'bowl', 'Bowl') returning id",
        (v["id"],),
    ).fetchone()
    assert item is not None
    db.execute(
        "insert into public.menu_item_variants (menu_item_id, slug, size_label, is_default) values (%s, 'regular', 'Regular', true)",
        (item["id"],),
    )
    yield unique_slug
    db.execute("delete from public.price_observations where vendor_id = %s", (v["id"],))
    db.execute("delete from public.vendors where id = %s", (v["id"],))


@pytest.fixture
def source(db: Conn, unique_slug: str) -> Iterator[SourceDefinition]:
    """An isolated copy of the manual price source, so tests never touch real price history."""
    test_source = replace(MANUAL_PRICES, slug=f"{unique_slug}-prices")
    yield test_source
    remove_source(db, test_source.slug, None)


def sheet(tmp_path: Path, name: str, *rows: str) -> Path:
    path = tmp_path / name
    path.write_text(HEADER + "\n".join(rows) + "\n", encoding="utf-8")
    return path


def prices(db: Conn, vendor: str) -> list[tuple[int, str, str]]:
    rows = db.execute(
        """select p.price_cents, p.first_seen_at::date::text as first, p.last_seen_at::date::text as last
           from public.price_observations p join public.vendors v on v.id = p.vendor_id
           where v.slug = %s order by p.first_seen_at""",
        (vendor,),
    ).fetchall()
    return [(int(r["price_cents"]), str(r["first"]), str(r["last"])) for r in rows]  # type: ignore[call-overload]


def row(vendor: str, price: str, day: str, postcode: str = "3065") -> str:
    return f"{vendor},S1,Store One,Fitzroy,VIC,{postcode},menu_item_variant,bowl/regular,online_pickup,{price},no,,{day},,"


def test_prices_are_recorded_and_unchanged_prices_extend_their_period(
    database_url: str, db: Conn, vendor: str, source: SourceDefinition, tmp_path: Path
) -> None:
    first = import_price_csv(
        database_url,
        source=source,
        path=sheet(tmp_path, "a.csv", row(vendor, "16.90", "2026-11-01")),
    )
    assert (first.recorded, first.errors) == (1, [])
    import_price_csv(
        database_url,
        source=source,
        path=sheet(tmp_path, "b.csv", row(vendor, "16.90", "2026-11-30")),
    )
    import_price_csv(
        database_url,
        source=source,
        path=sheet(tmp_path, "c.csv", row(vendor, "17.50", "2026-12-15")),
    )
    assert prices(db, vendor) == [
        (1690, "2026-11-01", "2026-11-30"),
        (1750, "2026-12-15", "2026-12-15"),
    ]


def test_one_bad_row_is_rejected_without_losing_the_others(
    database_url: str, db: Conn, vendor: str, source: SourceDefinition, tmp_path: Path
) -> None:
    result = import_price_csv(database_url, source=source, path=sheet(
        tmp_path, "mixed.csv",
        row(vendor, "16.90", "2026-11-01"),
        row(vendor, "16.90", "2026-11-01", postcode="ABCD"),
        f"{vendor},S1,Store One,Fitzroy,VIC,3065,menu_item_variant,burrito/regular,online_pickup,15.00,no,,2026-11-01,,",
    ))  # fmt: skip
    assert result.recorded == 1
    assert [error.split(":")[0] for error in result.errors] == ["line 3", "line 4"]
    assert "no menu_item_variant at 'burrito/regular'" in result.errors[1]
    assert prices(db, vendor) == [(1690, "2026-11-01", "2026-11-01")]


def test_a_large_price_jump_is_imported_but_flagged(
    database_url: str, db: Conn, vendor: str, source: SourceDefinition, tmp_path: Path
) -> None:
    import_price_csv(
        database_url,
        source=source,
        path=sheet(tmp_path, "a.csv", row(vendor, "16.90", "2026-11-01")),
    )
    import_price_csv(
        database_url,
        source=source,
        path=sheet(tmp_path, "b.csv", row(vendor, "169.00", "2026-11-02")),
    )
    flagged = db.execute(
        "select count(*) as n from public.data_quality_issues where issue_code = 'price_jump' "
        "and details ->> 'previous_cents' = '1690'"
    ).fetchone()
    assert flagged is not None and flagged["n"] == 1
