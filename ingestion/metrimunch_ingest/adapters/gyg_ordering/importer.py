"""Records the prices in a GYG ordering-site snapshot against our GYG items."""

from __future__ import annotations

from pathlib import Path
from zoneinfo import ZoneInfo

from metrimunch_ingest.adapters.gyg_ordering.mapping import map_menu
from metrimunch_ingest.adapters.gyg_ordering.snapshot import MenuSnapshot
from metrimunch_ingest.ordering import Mapping, record_mapping, variants_for
from metrimunch_ingest.prices import ImportResult, StoreLocation
from metrimunch_ingest.sources import GYG_ORDERING

MELBOURNE = ZoneInfo("Australia/Melbourne")


def import_gyg_ordering(database_url: str, path: Path) -> tuple[ImportResult, Mapping]:
    snapshot = MenuSnapshot.model_validate_json(path.read_text(encoding="utf-8"))
    vendor = GYG_ORDERING.vendor
    assert vendor is not None
    mapping = map_menu(snapshot, variants_for(database_url, vendor.slug))
    store = StoreLocation(
        external_id=str(snapshot.store_id),
        name=f"{vendor.name} {snapshot.store.strip()}",
        suburb=snapshot.suburb,
        state=snapshot.state,
        postcode=snapshot.postcode,
    )
    observed_on = snapshot.captured_at.astimezone(MELBOURNE).date()
    recorded = record_mapping(
        database_url, GYG_ORDERING, store, observed_on, snapshot.source_url, path, mapping
    )
    return recorded, mapping
