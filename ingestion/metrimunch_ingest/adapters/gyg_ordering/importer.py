"""Records the prices in a GYG ordering-site snapshot against our GYG items."""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
from zoneinfo import ZoneInfo

import psycopg

from metrimunch_ingest.adapters.base import sha256_of
from metrimunch_ingest.adapters.gyg_ordering.mapping import Mapping, Option, Variant, map_menu
from metrimunch_ingest.adapters.gyg_ordering.snapshot import MenuSnapshot
from metrimunch_ingest.load import runs
from metrimunch_ingest.models import DocumentInfo, PriceRow
from metrimunch_ingest.prices import ImportResult, Observation, StoreLocation, record_prices
from metrimunch_ingest.sources import GYG_ORDERING

MELBOURNE = ZoneInfo("Australia/Melbourne")


@dataclass
class OrderingImport:
    recorded: ImportResult
    mapping: Mapping


def load_variants(conn: psycopg.Connection[dict[str, object]], vendor_slug: str) -> list[Variant]:
    """Our active sizes for a vendor, each with its active options."""
    rows = conn.execute(
        """select i.slug as item, v.slug as size, g.slug as group_slug, o.slug as option_slug,
                  o.label, o.action::text as action, o.is_default
           from public.menu_items i
           join public.vendors vd on vd.id = i.vendor_id
           join public.menu_item_variants v on v.menu_item_id = i.id
           left join public.modifier_groups g on g.variant_id = v.id
           left join public.modifier_options o on o.group_id = g.id and o.status = 'active'
           where vd.slug = %s and i.status = 'active' and v.status = 'active'
           order by i.slug, v.slug, g.slug, o.sort_order""",
        (vendor_slug,),
    ).fetchall()
    options: dict[tuple[str, str], list[Option]] = {}
    for row in rows:
        key = (str(row["item"]), str(row["size"]))
        options.setdefault(key, [])
        if row["option_slug"] is not None:
            options[key].append(
                Option(
                    group=str(row["group_slug"]),
                    slug=str(row["option_slug"]),
                    label=str(row["label"]),
                    action=str(row["action"]),
                    is_default=bool(row["is_default"]),
                )
            )
    return [Variant(item, size, tuple(found)) for (item, size), found in options.items()]


def import_gyg_ordering(database_url: str, path: Path) -> OrderingImport:
    snapshot = MenuSnapshot.model_validate_json(path.read_text(encoding="utf-8"))
    vendor = GYG_ORDERING.vendor
    assert vendor is not None
    with runs.connect(database_url) as conn:
        variants = load_variants(conn, vendor.slug)
    mapping = map_menu(snapshot, variants)

    observed_on = snapshot.captured_at.astimezone(MELBOURNE).date()
    location = StoreLocation(
        external_id=str(snapshot.store_id),
        name=f"{vendor.name} {snapshot.store.strip()}",
        suburb=snapshot.suburb,
        state=snapshot.state,
        postcode=snapshot.postcode,
    )
    observations = [
        Observation(
            label=priced.path,
            row=PriceRow(
                vendor_slug=vendor.slug,
                location_external_id=location.external_id,
                subject_kind=priced.kind,
                subject_path=priced.path,
                channel="online_pickup",
                price_cents=priced.cents,
                observed_on=observed_on,
                source_url=snapshot.source_url,
                note=f"Ordering site: {priced.found_as}",
            ),
            location=location,
        )
        for priced in mapping.prices
    ]
    document = DocumentInfo(
        url=snapshot.source_url,
        title=f"{vendor.name} {snapshot.store.strip()} menu, {observed_on.isoformat()}",
        effective_date=observed_on,
        sha256=sha256_of(path),
        page_count=None,
    )
    recorded = record_prices(database_url, GYG_ORDERING, document, observations, "official")
    return OrderingImport(recorded=recorded, mapping=mapping)
