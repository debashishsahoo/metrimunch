"""Records the prices in a Grill'd ordering snapshot against the items built from it."""

from __future__ import annotations

from pathlib import Path

from metrimunch_ingest.adapters.grilld.adapter import MELBOURNE, build, read_snapshot
from metrimunch_ingest.ordering import Mapping, record_mapping
from metrimunch_ingest.prices import ImportResult, StoreLocation
from metrimunch_ingest.sources import GRILLD_ORDERING


def import_grilld_ordering(database_url: str, path: Path) -> tuple[ImportResult, Mapping]:
    snapshot = read_snapshot(path)
    if snapshot is None:
        raise ValueError(f"{path.name} isn't a Grill'd ordering snapshot.")
    mapping = build(snapshot).prices
    address = snapshot.address or ""
    postcode = address.rsplit(",", 1)[-1].strip() if address else None
    store = StoreLocation(
        external_id=str(snapshot.store_id),
        name=snapshot.store,
        suburb="Melbourne" if "Melbourne" in address else None,
        state="VIC" if "VIC" in address else None,
        postcode=postcode if postcode and postcode.isdigit() else None,
    )
    observed_on = snapshot.captured_at.astimezone(MELBOURNE).date()
    recorded = record_mapping(
        database_url, GRILLD_ORDERING, store, observed_on, snapshot.source_url, path, mapping
    )
    return recorded, mapping
