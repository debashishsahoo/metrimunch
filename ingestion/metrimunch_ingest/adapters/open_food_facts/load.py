"""Writing an Open Food Facts product into the catalog.

Each product's record is its own source document (its page on Open Food
Facts, fingerprinted), so the app can cite exactly where a figure came from
and history is kept when a record is edited upstream: the old nutrition rows
are closed, not overwritten.
"""

from __future__ import annotations

import json
from typing import Literal

import psycopg
from psycopg import sql

from metrimunch_ingest.adapters.open_food_facts.mapping import CATEGORIES, ProductRecord
from metrimunch_ingest.load.menu_promotion import NUTRIENT_FIELDS
from metrimunch_ingest.slugs import slugify

Conn = psycopg.Connection[dict[str, object]]
KJ_PER_KCAL = 4.184


def _id(row: dict[str, object] | None) -> str:
    assert row is not None, "insert ... returning id gave no row"
    return str(row["id"])


def _category(conn: Conn, slug: str) -> str:
    category = CATEGORIES[slug]
    parent = _id(
        conn.execute(
            """insert into public.product_categories (slug, name) values (%s, %s)
               on conflict (slug) do update set name = public.product_categories.name
               returning id""",
            (category.parent_slug, category.parent_name),
        ).fetchone()
    )
    return _id(
        conn.execute(
            """insert into public.product_categories (slug, name, parent_id) values (%s, %s, %s)
               on conflict (slug) do update set parent_id = excluded.parent_id
               returning id""",
            (category.slug, category.name, parent),
        ).fetchone()
    )


def _brand(conn: Conn, name: str) -> str:
    return _id(
        conn.execute(
            """insert into public.brands (slug, name) values (%s, %s)
               on conflict (slug) do update set name = excluded.name
               returning id""",
            (slugify(name), name),
        ).fetchone()
    )


def _with_both_energies(values: dict[str, float | None]) -> tuple[dict[str, float | None], bool]:
    """Fills in kcal from kJ (or the reverse) when only one is given, and says if it did."""
    kj, kcal = values["energy_kj"], values["energy_kcal"]
    if kcal is None and kj is not None:
        return {**values, "energy_kcal": round(kj / KJ_PER_KCAL, 1)}, True
    if kj is None and kcal is not None:
        return {**values, "energy_kj": round(kcal * KJ_PER_KCAL)}, False
    return values, False


def load_product(
    conn: Conn, source_id: str, run_id: str, record: ProductRecord
) -> Literal["new", "changed", "unchanged"]:
    """Upserts the product, pack, barcode and nutrition. Call inside a transaction."""
    existing = conn.execute(
        "select id from public.source_documents where source_id = %s and sha256 = %s",
        (source_id, record.content_hash),
    ).fetchone()
    if existing is not None:
        # Same record as last time: just note that it was checked.
        conn.execute(
            """update public.nutrition_profiles set last_verified_at = now()
               where source_document_id = %s and valid_to is null""",
            (existing["id"],),
        )
        return "unchanged"

    category_id = _category(conn, record.category_slug)
    brand_id = _brand(conn, record.brand)
    beverage = CATEGORIES[record.category_slug].beverage_type
    product_id = _id(
        conn.execute(
            """insert into public.products (brand_id, category_id, slug, name, is_alcoholic)
               values (%s, %s, %s, %s, %s)
               on conflict (slug) do update set
                 name = excluded.name, category_id = excluded.category_id,
                 is_alcoholic = excluded.is_alcoholic, status = 'active'
               returning id""",
            (brand_id, category_id, record.product_slug, record.name, beverage is not None),
        ).fetchone()
    )
    pack = record.pack
    variant_id = _id(
        conn.execute(
            """insert into public.product_variants
                 (product_id, slug, pack_description, units_per_pack, unit_quantity, unit_measure,
                  serving_quantity, serving_unit)
               values (%s, %s, %s, %s, %s, %s, %s, %s)
               on conflict (slug) do update set
                 pack_description = excluded.pack_description, units_per_pack = excluded.units_per_pack,
                 unit_quantity = excluded.unit_quantity, unit_measure = excluded.unit_measure,
                 serving_quantity = excluded.serving_quantity, serving_unit = excluded.serving_unit,
                 status = 'active'
               returning id""",
            (
                product_id,
                record.variant_slug,
                pack.description,
                pack.units_per_pack,
                pack.unit_quantity,
                pack.unit_measure,
                record.serving_quantity,
                record.serving_unit,
            ),
        ).fetchone()
    )
    conn.execute(
        """insert into public.product_barcodes (gtin, variant_id) values (%s, %s)
           on conflict (gtin) do update set variant_id = excluded.variant_id""",
        (record.barcode, variant_id),
    )

    document_id = _id(
        conn.execute(
            """insert into public.source_documents (source_id, url, title, sha256, is_current)
               values (%s, %s, %s, %s, true) returning id""",
            (
                source_id,
                record.product_url,
                f"{record.brand} {record.name} on Open Food Facts",
                record.content_hash,
            ),
        ).fetchone()
    )
    conn.execute(
        """update public.source_documents set is_current = false, superseded_by = %s
           where source_id = %s and url = %s and id <> %s and is_current""",
        (document_id, source_id, record.product_url, document_id),
    )

    if beverage is not None and record.abv_percent is not None:
        conn.execute(
            """insert into public.alcohol_attributes (product_id, beverage_type, abv_percent,
                                                      abv_source_document_id)
               values (%s, %s, %s, %s)
               on conflict (product_id) do update set abv_percent = excluded.abv_percent,
                 abv_source_document_id = excluded.abv_source_document_id""",
            (product_id, beverage, record.abv_percent, document_id),
        )
        conn.execute(
            """insert into public.alcohol_container_attributes (variant_id, container_type,
                                                                container_volume_ml)
               values (%s, 'other', %s)
               on conflict (variant_id) do update set container_volume_ml = excluded.container_volume_ml""",
            (variant_id, pack.unit_quantity),
        )

    # Close this source's earlier figures for the product; history is kept, not overwritten.
    closed = conn.execute(
        """update public.nutrition_profiles set valid_to = now()
           where product_id = %s and valid_to is null
             and source_document_id in (select id from public.source_documents where source_id = %s)""",
        (product_id, source_id),
    )
    for fact in record.facts:
        values, kcal_derived = _with_both_energies(fact.nutrients.model_dump())
        conn.execute(
            sql.SQL(
                """insert into public.nutrition_profiles
                     (product_id, basis, serving_quantity, serving_unit, {nutrients},
                      energy_kcal_is_derived, source_document_id, source_locator, source_values,
                      verification_status, last_verified_at, ingestion_run_id)
                   values (%s, %s, %s, %s, {placeholders}, %s, %s, %s, %s, %s, now(), %s)"""
            ).format(
                nutrients=sql.SQL(", ").join(sql.Identifier(name) for name in NUTRIENT_FIELDS),
                placeholders=sql.SQL(", ").join(sql.Placeholder() * len(NUTRIENT_FIELDS)),
            ),
            (
                product_id,
                fact.basis,
                fact.serving_quantity,
                fact.serving_unit,
                *(values[name] for name in NUTRIENT_FIELDS),
                kcal_derived,
                document_id,
                fact.source_locator,
                json.dumps(fact.source_values),
                fact.verification_status,
                run_id,
            ),
        )
    return "changed" if closed.rowcount > 0 else "new"
