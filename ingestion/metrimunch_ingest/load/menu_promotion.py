"""Writes validated menu records into the live catalog.

Structure (items, sizes, options, official builds) is upserted by slug.
Nutrition is never overwritten: a changed value closes the old row and adds
a new one, so the history of what each document said is kept.
"""

from __future__ import annotations

import json
import math
from decimal import Decimal
from typing import Literal

import psycopg
from psycopg import sql

from metrimunch_ingest.load.runs import RunContext
from metrimunch_ingest.models import Component, MenuItem, Nutrients, NutritionFact, Option, Variant

Connection = psycopg.Connection[dict[str, object]]
FactSubject = Literal["menu_configuration_id", "modifier_option_id"]
NUTRIENT_FIELDS = tuple(Nutrients.model_fields)


def promote_components(
    conn: Connection, vendor_id: str, components: list[Component]
) -> dict[str, str]:
    ids: dict[str, str] = {}
    for component in components:
        row = conn.execute(
            """insert into public.components (vendor_id, slug, name, component_class)
               values (%s, %s, %s, %s)
               on conflict (vendor_id, slug) do update
                 set name = excluded.name, component_class = excluded.component_class
               returning id""",
            (vendor_id, component.slug, component.name, component.component_class),
        ).fetchone()
        assert row is not None
        ids[component.slug] = str(row["id"])
    return ids


def promote_item(
    conn: Connection,
    context: RunContext,
    item: MenuItem,
    component_ids: dict[str, str],
    section_order: int = 0,
) -> None:
    assert context.vendor_id is not None
    category = conn.execute(
        """insert into public.menu_categories (vendor_id, slug, name, sort_order)
           values (%s, %s, %s, %s)
           on conflict (vendor_id, slug) do update
             set name = excluded.name, sort_order = excluded.sort_order
           returning id""",
        (context.vendor_id, item.category_slug, item.category_name, section_order),
    ).fetchone()
    assert category is not None
    row = conn.execute(
        """insert into public.menu_items (vendor_id, menu_category_id, slug, name, description, status)
           values (%s, %s, %s, %s, %s, 'active')
           on conflict (vendor_id, slug) do update set menu_category_id = excluded.menu_category_id,
             name = excluded.name, description = coalesce(excluded.description, menu_items.description),
             status = 'active'
           returning id""",
        (context.vendor_id, category["id"], item.slug, item.name, item.description),
    ).fetchone()
    assert row is not None
    item_id = str(row["id"])

    default_slug = next(variant.slug for variant in item.variants if variant.is_default)
    # Only one default size is allowed at a time, so clear the old one first.
    conn.execute(
        "update public.menu_item_variants set is_default = false where menu_item_id = %s and slug <> %s",
        (item_id, default_slug),
    )
    for variant in item.variants:
        _promote_variant(conn, context, item_id, variant, component_ids)


def discontinue_missing(
    conn: Connection, vendor_id: str, previous: set[str], current: set[str]
) -> int:
    """Items the last guide had but this one doesn't are kept, marked discontinued."""
    missing = sorted(previous - current)
    if missing:
        conn.execute(
            """update public.menu_items set status = 'discontinued'
               where vendor_id = %s and slug = any(%s)""",
            (vendor_id, missing),
        )
    return len(missing)


def _promote_variant(
    conn: Connection,
    context: RunContext,
    item_id: str,
    variant: Variant,
    component_ids: dict[str, str],
) -> None:
    row = conn.execute(
        """insert into public.menu_item_variants (menu_item_id, slug, size_label, is_default, status)
           values (%s, %s, %s, %s, 'active')
           on conflict (menu_item_id, slug) do update
             set size_label = excluded.size_label, is_default = excluded.is_default, status = 'active'
           returning id""",
        (item_id, variant.slug, variant.size_label, variant.is_default),
    ).fetchone()
    assert row is not None
    variant_id = str(row["id"])

    option_ids: dict[str, str] = {}
    for group_index, group in enumerate(variant.groups):
        group_row = conn.execute(
            """insert into public.modifier_groups (variant_id, slug, name, min_select, max_select, sort_order)
               values (%s, %s, %s, %s, %s, %s)
               on conflict (variant_id, slug) do update set name = excluded.name,
                 min_select = excluded.min_select, max_select = excluded.max_select,
                 sort_order = excluded.sort_order
               returning id""",
            (variant_id, group.slug, group.name, group.min_select, group.max_select, group_index),
        ).fetchone()
        assert group_row is not None
        for option_index, option in enumerate(group.options):
            option_id = _promote_option(
                conn, str(group_row["id"]), option, option_index, component_ids
            )
            option_ids[option.slug] = option_id
            if option.delta is not None:
                _write_fact(conn, context, "modifier_option_id", option_id, option.delta)

    # Options this document no longer lists are withdrawn, keeping their history and prices.
    conn.execute(
        """update public.modifier_options o set status = 'discontinued'
           from public.modifier_groups g
           where o.group_id = g.id and g.variant_id = %s and o.status = 'active'
             and not (o.id = any(%s::uuid[]))""",
        (variant_id, list(option_ids.values())),
    )

    standard_label = next(config.label for config in variant.configurations if config.is_standard)
    conn.execute(
        "update public.menu_configurations set is_standard = false where variant_id = %s and label <> %s",
        (variant_id, standard_label),
    )
    for config in variant.configurations:
        config_row = conn.execute(
            """insert into public.menu_configurations (variant_id, label, is_standard) values (%s, %s, %s)
               on conflict (variant_id, label) do update set is_standard = excluded.is_standard
               returning id""",
            (variant_id, config.label, config.is_standard),
        ).fetchone()
        assert config_row is not None
        config_id = str(config_row["id"])
        conn.execute(
            "delete from public.menu_configuration_options where configuration_id = %s",
            (config_id,),
        )
        for slug in config.option_slugs:
            conn.execute(
                "insert into public.menu_configuration_options (configuration_id, option_id) values (%s, %s)",
                (config_id, option_ids[slug]),
            )
        for fact in config.facts:
            _write_fact(conn, context, "menu_configuration_id", config_id, fact)


def _promote_option(
    conn: Connection, group_id: str, option: Option, sort_order: int, component_ids: dict[str, str]
) -> str:
    row = conn.execute(
        """insert into public.modifier_options (group_id, slug, label, action, component_id,
                                                replaces_component_id, max_quantity, is_default, sort_order)
           values (%s, %s, %s, %s, %s, %s, %s, %s, %s)
           on conflict (group_id, slug) do update set label = excluded.label, action = excluded.action,
             component_id = excluded.component_id, replaces_component_id = excluded.replaces_component_id,
             max_quantity = excluded.max_quantity, is_default = excluded.is_default,
             sort_order = excluded.sort_order, status = 'active'
           returning id""",
        (
            group_id,
            option.slug,
            option.label,
            option.action,
            _component_id(component_ids, option.component_slug, option),
            _component_id(component_ids, option.replaces_component_slug, option),
            option.max_quantity,
            option.is_default,
            sort_order,
        ),
    ).fetchone()
    assert row is not None
    return str(row["id"])


def _component_id(component_ids: dict[str, str], slug: str | None, option: Option) -> str | None:
    """Fails loudly rather than dropping the link when a document refers to an unknown ingredient."""
    if slug is None:
        return None
    if slug not in component_ids:
        raise KeyError(
            f"Option '{option.slug}' refers to ingredient '{slug}', which the document never defines."
        )
    return component_ids[slug]


def _write_fact(
    conn: Connection,
    context: RunContext,
    subject: FactSubject,
    subject_id: str,
    fact: NutritionFact,
) -> None:
    """Adds, re-cites or confirms one nutrition fact without losing earlier values."""
    assert context.document_id is not None
    context.counts.checked += 1
    nutrient_columns = sql.SQL(", ").join(sql.Identifier("np", name) for name in NUTRIENT_FIELDS)
    current = conn.execute(
        sql.SQL(
            """select np.id, np.source_document_id, np.serving_quantity, np.serving_unit, {nutrients}
               from public.nutrition_profiles np
               join public.source_documents d on d.id = np.source_document_id
               where {subject} = %s and np.basis = %s and np.valid_to is null and d.source_id = %s"""
        ).format(nutrients=nutrient_columns, subject=sql.Identifier("np", subject)),
        (subject_id, fact.basis, context.source_id),
    ).fetchone()

    if current is not None:
        same_values = _same_values(current, fact)
        if same_values and str(current["source_document_id"]) == context.document_id:
            conn.execute(
                "update public.nutrition_profiles set last_verified_at = now() where id = %s",
                (current["id"],),
            )
            context.counts.unchanged += 1
            return
        conn.execute(
            "update public.nutrition_profiles set valid_to = now() where id = %s", (current["id"],)
        )
        if same_values:
            context.counts.unchanged += 1
        else:
            context.counts.changed += 1
    else:
        context.counts.new += 1

    nutrients = fact.nutrients.model_dump()
    conn.execute(
        sql.SQL(
            """insert into public.nutrition_profiles ({subject}, basis, serving_quantity, serving_unit,
                 {nutrients}, source_document_id, source_locator, source_values, verification_status,
                 derivation, energy_kcal_is_derived, last_verified_at, ingestion_run_id)
               values (%s, %s, %s, %s, {placeholders}, %s, %s, %s, %s, %s, %s, now(), %s)"""
        ).format(
            subject=sql.Identifier(subject),
            nutrients=sql.SQL(", ").join(sql.Identifier(name) for name in NUTRIENT_FIELDS),
            placeholders=sql.SQL(", ").join(sql.Placeholder() * len(NUTRIENT_FIELDS)),
        ),
        (
            subject_id,
            fact.basis,
            fact.serving_quantity,
            fact.serving_unit,
            *(nutrients[name] for name in NUTRIENT_FIELDS),
            context.document_id,
            fact.source_locator,
            json.dumps(fact.source_values),
            fact.verification_status,
            json.dumps(fact.derivation) if fact.derivation else None,
            fact.energy_kcal_is_derived,
            context.run_id,
        ),
    )


def _same_values(row: dict[str, object], fact: NutritionFact) -> bool:
    expected = {**fact.nutrients.model_dump(), "serving_quantity": fact.serving_quantity}
    for name, value in expected.items():
        stored = row[name]
        if (stored is None) != (value is None):
            return False
        if stored is None or value is None:
            continue
        # Postgres numeric columns arrive as Decimal.
        assert isinstance(stored, int | float | Decimal)
        if not math.isclose(float(stored), float(value), abs_tol=1e-9):
            return False
    return row["serving_unit"] == fact.serving_unit
