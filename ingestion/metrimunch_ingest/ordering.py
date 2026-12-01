"""What every ordering-site price import shares.

A chain's ordering site is captured into a snapshot for one store (see
`capture/`). A chain-specific mapping matches the snapshot to our menu items
and works out each price; this module supplies our side of the match (each
size with its options) and records the result.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date
from pathlib import Path
from typing import Literal

import psycopg

from metrimunch_ingest.adapters.base import sha256_of
from metrimunch_ingest.load import runs
from metrimunch_ingest.models import DocumentInfo, PriceRow
from metrimunch_ingest.prices import ImportResult, Observation, StoreLocation, record_prices
from metrimunch_ingest.sources import SourceDefinition

SubjectKind = Literal["menu_item_variant", "modifier_option"]


@dataclass(frozen=True)
class Option:
    group: str
    slug: str
    label: str
    action: str
    is_default: bool


@dataclass(frozen=True)
class Variant:
    """One of our items at one size, with its active options."""

    item: str
    size: str
    options: tuple[Option, ...] = ()
    name: str = ""

    @property
    def path(self) -> str:
        return f"{self.item}/{self.size}"

    def option_path(self, option: Option) -> str:
        return f"{self.path}/{option.group}/{option.slug}"


@dataclass(frozen=True)
class PricedSubject:
    kind: SubjectKind
    path: str
    cents: int
    found_as: str


@dataclass
class Mapping:
    prices: list[PricedSubject] = field(default_factory=list)
    unmatched: list[str] = field(default_factory=list)

    def extend(self, other: Mapping) -> None:
        self.prices.extend(other.prices)
        self.unmatched.extend(other.unmatched)


def cents(dollars: float) -> int:
    return round(dollars * 100)


def load_variants(conn: psycopg.Connection[dict[str, object]], vendor_slug: str) -> list[Variant]:
    """Our active sizes for a vendor, each with its active options."""
    rows = conn.execute(
        """select i.slug as item, i.name, v.slug as size, g.slug as group_slug,
                  o.slug as option_slug, o.label, o.action::text as action, o.is_default
           from public.menu_items i
           join public.vendors vd on vd.id = i.vendor_id
           join public.menu_item_variants v on v.menu_item_id = i.id
           left join public.modifier_groups g on g.variant_id = v.id
           left join public.modifier_options o on o.group_id = g.id and o.status = 'active'
           where vd.slug = %s and i.status = 'active' and v.status = 'active'
           order by i.slug, v.slug, g.slug, o.sort_order""",
        (vendor_slug,),
    ).fetchall()
    names: dict[tuple[str, str], str] = {}
    options: dict[tuple[str, str], list[Option]] = {}
    for row in rows:
        key = (str(row["item"]), str(row["size"]))
        names[key] = str(row["name"])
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
    return [
        Variant(item, size, tuple(found), names[(item, size)])
        for (item, size), found in options.items()
    ]


def record_mapping(
    database_url: str,
    source: SourceDefinition,
    store: StoreLocation,
    observed_on: date,
    source_url: str,
    snapshot_path: Path,
    mapping: Mapping,
) -> ImportResult:
    """Records the mapped prices as official pickup prices at the store."""
    vendor = source.vendor
    assert vendor is not None, f"{source.slug} has no vendor"
    observations = [
        Observation(
            label=priced.path,
            row=PriceRow(
                vendor_slug=vendor.slug,
                location_external_id=store.external_id,
                subject_kind=priced.kind,
                subject_path=priced.path,
                channel="online_pickup",
                price_cents=priced.cents,
                observed_on=observed_on,
                source_url=source_url,
                note=f"Ordering site: {priced.found_as}",
            ),
            location=store,
        )
        for priced in mapping.prices
    ]
    document = DocumentInfo(
        url=source_url,
        title=f"{store.name} menu, {observed_on.isoformat()}",
        effective_date=observed_on,
        sha256=sha256_of(snapshot_path),
        page_count=None,
    )
    return record_prices(database_url, source, document, observations, "official")


def variants_for(database_url: str, vendor_slug: str) -> list[Variant]:
    with runs.connect(database_url) as conn:
        return load_variants(conn, vendor_slug)
