"""Zambrero store prices from its ordering app's item dialogs.

The snapshot holds, per item, each option card (section, name, price) and the
dialog's text, which also carries the "extra" rows ("EXTRA CHEESE | +$1.00").
Choosing a protein, a sauce, or leaving something out costs nothing; the item's
price is the dialog's total for the standard build.
"""

from __future__ import annotations

import json
import re
from datetime import datetime
from pathlib import Path
from typing import Any
from zoneinfo import ZoneInfo

from metrimunch_ingest.ordering import (
    Mapping,
    PricedSubject,
    Variant,
    cents,
    record_mapping,
    variants_for,
)
from metrimunch_ingest.prices import ImportResult, StoreLocation
from metrimunch_ingest.slugs import slugify
from metrimunch_ingest.sources import ZAMBRERO_ORDERING

MELBOURNE = ZoneInfo("Australia/Melbourne")
_MONEY = re.compile(r"\$(\d+(?:\.\d\d)?)")
SIZES = {"Big ": "big", "Small ": "small"}
NAMES = {
    "Quesadilla Stack": ("quesadilla", "regular"),
    "Soft Taco": ("soft-taco", "regular"),
    "Dos Capas": ("dos-capas", "regular"),
    "Kids Burrito": ("kids-burrito", "with-corn-chips"),
    "Kids Nachos": ("kids-nachos", "standard"),
    "Kids Quesadilla - Cheese & Protein": ("kids-quesadilla", "with-corn-chips"),
}
# Our add-on -> how the dialog shows it: an option card's name, or an "EXTRA ..." row.
CARDS = {
    "add-guacamole": "Guacamole",
    "add-kale-slaw": "Kale Slaw",
    "add-fire-roasted-capsicum-and-onion": "Fire Roasted Capsicum & Onion",
    "add-signature-salsa": "Signature Salsa",
    "add-pickled-red-onion": "Pickled Red Onion",
}
ROWS = {
    "extra-cheese": "EXTRA CHEESE",
    "extra-sour-cream": "EXTRA SOUR CREAM",
    "add-extra-protein": "EXTRA SELECTION",
}


def _placement(name: str) -> tuple[str, str]:
    if name in NAMES:
        return NAMES[name]
    for prefix, size in SIZES.items():
        if name.startswith(prefix):
            return slugify(name.removeprefix(prefix)), size
    return slugify(name), "regular"


def _money(text: str | None) -> float | None:
    match = _MONEY.search(text or "")
    return float(match.group(1)) if match else None


def _row_price(text: str, row: str) -> float | None:
    """ "... | EXTRA CHEESE | +$1.00 | ..." -> 1.0"""
    parts = [p.strip() for p in text.split(" | ")]
    for index, part in enumerate(parts):
        if part.upper() == row:
            return _money(parts[index + 1]) if index + 1 < len(parts) else None
    return None


def map_item(variant: Variant, dialog: dict[str, Any]) -> Mapping:
    result = Mapping()
    total = _money(dialog.get("total"))
    if total is None:
        result.unmatched.append(f"{variant.path}: no price in the dialog")
        return result
    result.prices.append(
        PricedSubject("menu_item_variant", variant.path, cents(total), "Zambrero app")
    )
    cards = {str(o[1]): _money(str(o[2])) or 0.0 for o in dialog.get("options", [])}
    text = str(dialog.get("text", ""))
    for option in variant.options:
        path = variant.option_path(option)
        if option.is_default:
            continue
        price: float | None = None
        if option.group in ("filling", "sauce", "leave-out"):
            price = 0.0
        elif option.slug in CARDS and CARDS[option.slug] in cards:
            price = cards[CARDS[option.slug]]
        elif option.slug in ROWS:
            price = _row_price(text, ROWS[option.slug])
        if price is None:
            result.unmatched.append(f"{path}: not in this item's dialog")
            continue
        result.prices.append(PricedSubject("modifier_option", path, cents(price), option.label))
    return result


def import_zambrero_ordering(database_url: str, path: Path) -> tuple[ImportResult, Mapping]:
    snapshot = json.loads(path.read_text(encoding="utf-8"))
    variants = {(v.item, v.size): v for v in variants_for(database_url, "zambrero")}
    mapping = Mapping()
    for name, dialog in snapshot["items"].items():
        if not isinstance(dialog, dict):
            mapping.unmatched.append(f"{name}: not captured")
            continue
        item, size = _placement(name)
        variant = variants.get((item, size))
        if variant is None:
            mapping.unmatched.append(f"{name}: no matching item")
            continue
        mapping.extend(map_item(variant, dialog))
        # Kids items come with corn chips; kids' chips instead cost the card's price more.
        chips = next((o for o in dialog.get("options", []) if o[1] == "Kids Chips"), None)
        with_chips = variants.get((item, "with-chips"))
        total = _money(dialog.get("total"))
        if chips is not None and with_chips is not None and total is not None:
            extra = _money(chips[2]) or 0.0
            mapping.prices.append(
                PricedSubject(
                    "menu_item_variant",
                    with_chips.path,
                    cents(total + extra),
                    f"{name} with Kids Chips",
                )
            )
    captured = datetime.fromisoformat(snapshot["capturedAt"].replace("Z", "+00:00"))
    store = StoreLocation(
        external_id="103-elizabeth-st-melbourne",
        name="Zambrero 103 Elizabeth St",
        suburb="Melbourne",
        state="VIC",
        postcode="3000",
    )
    recorded = record_mapping(
        database_url,
        ZAMBRERO_ORDERING,
        store,
        captured.astimezone(MELBOURNE).date(),
        snapshot["sourceUrl"],
        path,
        mapping,
    )
    return recorded, mapping
