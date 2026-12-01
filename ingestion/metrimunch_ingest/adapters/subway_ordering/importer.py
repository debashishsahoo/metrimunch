"""Records the prices in a Subway ordering-site snapshot against our Subway items."""

from __future__ import annotations

from pathlib import Path
from zoneinfo import ZoneInfo

from metrimunch_ingest.adapters.subway_ordering.mapping import map_menu
from metrimunch_ingest.adapters.subway_ordering.snapshot import MenuSnapshot
from metrimunch_ingest.ordering import Mapping, record_mapping, variants_for
from metrimunch_ingest.prices import ImportResult, StoreLocation
from metrimunch_ingest.slugs import slugify
from metrimunch_ingest.sources import SUBWAY_ORDERING

MELBOURNE = ZoneInfo("Australia/Melbourne")


def import_subway_ordering(database_url: str, path: Path) -> tuple[ImportResult, Mapping]:
    snapshot = MenuSnapshot.model_validate_json(path.read_text(encoding="utf-8"))
    vendor = SUBWAY_ORDERING.vendor
    assert vendor is not None
    mapping = map_menu(snapshot, variants_for(database_url, vendor.slug))
    store = StoreLocation(
        # The site doesn't show a store number, so the address identifies the store.
        external_id=slugify(f"{snapshot.store} {snapshot.suburb or ''}"),
        name=f"{vendor.name} {snapshot.store}",
        suburb=snapshot.suburb,
        state=snapshot.state,
        postcode=snapshot.postcode,
    )
    observed_on = snapshot.captured_at.astimezone(MELBOURNE).date()
    recorded = record_mapping(
        database_url, SUBWAY_ORDERING, store, observed_on, snapshot.source_url, path, mapping
    )
    return recorded, mapping
