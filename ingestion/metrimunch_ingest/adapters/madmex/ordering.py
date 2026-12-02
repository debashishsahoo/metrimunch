"""Mad Mex store prices from its ordering app, matched to the calculator's items.

The snapshot holds, per menu item, the text of the app's "customise" panel:
the item's price, then each section ("Choose your Protein", "How do you like
it?", "Double Your Protein", "Extra Toppings", "Remove anything?") with its
options, each followed by "Add" and, when it costs extra, "+$1.00".

Salsas are named by heat in the app and by kind in the calculator; Mad Mex's
medium salsa is its tomatillo verde and its spicy one the habanero picante.
"""

from __future__ import annotations

import json
import re
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path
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
from metrimunch_ingest.sources import MAD_MEX_ORDERING

MELBOURNE = ZoneInfo("Australia/Melbourne")

# The app's item -> our item and size. Tacos and the Grande Melt (two fillings in the app,
# one in the calculator) aren't the same build, so they aren't priced.
ITEMS = {
    "Burrito": ("burrito", "regular"),
    "Burrito Small": ("burrito", "small"),
    "Naked Burrito": ("naked-burrito", "regular"),
    "Naked Burrito Small": ("naked-burrito", "small"),
    "Nachos": ("nachos", "regular"),
    "Nachos Small": ("nachos", "small"),
    "*NEW* Baja Burrito": ("baja-burrito", "regular"),
    "Small Baja Burrito": ("baja-burrito", "small"),
    "Nacho Fries": ("nacho-fries", "regular"),
    "Small Nacho Fries": ("nacho-fries", "small"),
    "Quesadilla": ("quesadilla", "regular"),
}
# Items priced from the menu list rather than a customise panel.
LISTED = {
    ("baja-fries", "regular"): "Baja Fries Regular",
    ("baja-fries", "small"): "Baja Fries Small",
    ("churros", "regular"): "Three Churros & Chocolate",
}

# The app's wording (lower case, without "(GF)"-style tags) -> the calculator's ingredient.
FILLINGS = {
    "slow cooked beef": "beef barbacoa",
    "grilled chicken": "chicken chipotle",
    "chorizo": "chorizo",
    "mexicali mince 100% plant-based": "mexicali mince",
    "veggie veracruz": "veggie veracruz",
    "cochinita pibil": "cochinita pibil pulled pork",
    "conchinita pibil": "cochinita pibil pulled pork",
}
SALSAS = {
    "mild salsa": "mild salsa (fire-roasted tomato)",
    "medium salsa": "salsa verde tomatillo",
    "spicy salsa": "salsa picante habanero",
}
TOPPINGS = {
    "fresh guacamole": "guacamole",
    "extra queso": "queso (cheese)",
    "extra cheese": "cheese shredded",
    "fajita (sauteed capsicum & onion)": "fajita mix",
    "jalapeños": "jalapenos sliced",
    "extra black beans": "black beans",
}
_TAGS = re.compile(r"\s*\((?:GF|VG|V|GF,\s*VG|GF,VG|GF,V)\)|\s*\*NEW\*", re.IGNORECASE)
_PRICE = re.compile(r"^\+?\$(\d+(?:\.\d\d)?)$")


@dataclass(frozen=True)
class PanelOption:
    section: str
    name: str
    price: float


def _clean(text: str) -> str:
    return _TAGS.sub("", text).strip().lower()


def read_panel(text: str) -> tuple[float | None, list[PanelOption]]:
    """The item's price and every option in its panel."""
    parts = [p.strip() for p in text.split(" | ")]
    base = None
    if "From" in parts:
        following = parts[parts.index("From") + 1]
        if (match := _PRICE.match(following)) is not None:
            base = float(match.group(1))
    options: list[PanelOption] = []
    section = ""
    for index, part in enumerate(parts):
        if part == "Add" and index > 0:
            nxt = parts[index + 1] if index + 1 < len(parts) else ""
            price = _PRICE.match(nxt)
            options.append(
                PanelOption(section, parts[index - 1], float(price.group(1)) if price else 0.0)
            )
        elif index + 1 < len(parts) and (
            parts[index + 1].startswith("Select")
            or parts[index + 1].startswith("Add up to")
            or parts[index + 1].startswith("/")
        ):
            section = part
    return base, options


def _slug_for(variant: Variant, group: str, wanted: str) -> str | None:
    for option in variant.options:
        if option.group == group and option.label.lower().replace(" (limited time)", "") == wanted:
            return option.slug
    return None


def map_panel(variant: Variant, text: str) -> Mapping:
    result = Mapping()
    base, options = read_panel(text)
    if base is None:
        result.unmatched.append(f"{variant.path}: no price in the panel")
        return result
    result.prices.append(
        PricedSubject("menu_item_variant", variant.path, cents(base), "Mad Mex app")
    )
    for option in options:
        name = _clean(option.name)
        section = option.section.lower()
        target: tuple[str, str | None] | None = None
        if section.startswith("choose your protein") or section.startswith("choice of protein"):
            target = ("filling", FILLINGS.get(name))
        elif section.startswith("how do you like"):
            target = ("salsa", SALSAS.get(name))
        elif section.startswith("double your protein"):
            filling = FILLINGS.get(name.removeprefix("extra ").strip())
            target = ("extra-protein", f"extra {filling}" if filling else None)
        elif section.startswith("extra toppings"):
            ingredient = TOPPINGS.get(name)
            if ingredient is not None:
                slug = _slug_for(variant, "extra-serve", f"extra {ingredient}") or _slug_for(
                    variant, "extras", ingredient
                )
                if slug is not None:
                    group = "extra-serve" if slug.startswith("extra-") else "extras"
                    result.prices.append(
                        PricedSubject(
                            "modifier_option",
                            f"{variant.path}/{group}/{slug}",
                            cents(option.price),
                            option.name,
                        )
                    )
                    continue
        if target is None or target[1] is None:
            continue
        slug = _slug_for(variant, target[0], target[1])
        if slug is None:
            result.unmatched.append(f"{variant.path}: no '{option.name}' option")
            continue
        result.prices.append(
            PricedSubject(
                "modifier_option",
                f"{variant.path}/{target[0]}/{slug}",
                cents(option.price),
                option.name,
            )
        )
    # Leaving something out is free in the app.
    for ours in variant.options:
        if ours.group == "leave-off":
            result.prices.append(
                PricedSubject(
                    "modifier_option", f"{variant.path}/leave-off/{ours.slug}", 0, ours.label
                )
            )
    return result


def _listed_price(panels: dict[str, str], name: str) -> float | None:
    for text in panels.values():
        parts = [p.strip() for p in text.split(" | ")]
        if name in parts:
            index = parts.index(name)
            for part in parts[index + 1 : index + 4]:
                if (match := _PRICE.match(part)) is not None:
                    return float(match.group(1))
    return None


def import_madmex_ordering(database_url: str, path: Path) -> tuple[ImportResult, Mapping]:
    snapshot = json.loads(path.read_text(encoding="utf-8"))
    panels: dict[str, str] = snapshot["panels"]
    listed: dict[str, float] = snapshot.get("listed", {})
    variants = {(v.item, v.size): v for v in variants_for(database_url, "mad-mex")}
    mapping = Mapping()
    for name, (item, size) in ITEMS.items():
        variant = variants.get((item, size))
        text = panels.get(name)
        if variant is None or not text or text == "not found":
            mapping.unmatched.append(f"{item}/{size}: not captured")
            continue
        mapping.extend(map_panel(variant, text))
    for (item, size), name in LISTED.items():
        price = listed.get(name) or _listed_price(panels, name)
        if (item, size) in variants and price is not None:
            mapping.prices.append(
                PricedSubject("menu_item_variant", f"{item}/{size}", cents(price), name)
            )
    captured = datetime.fromisoformat(snapshot["capturedAt"].replace("Z", "+00:00"))
    # "K038, Northland Shopping Centre, 2-50 Murray Rd, Preston VIC 3072"
    place = re.search(r"([A-Za-z ]+) (VIC|NSW|QLD|SA|WA|TAS|ACT|NT) (\d{4})$", snapshot["address"])
    store = StoreLocation(
        external_id=str(snapshot["storeId"]),
        name=f"Mad Mex {snapshot['store']}",
        suburb=place.group(1).strip() if place else None,
        state=place.group(2) if place else None,
        postcode=place.group(3) if place else None,
    )
    recorded = record_mapping(
        database_url,
        MAD_MEX_ORDERING,
        store,
        captured.astimezone(MELBOURNE).date(),
        snapshot["sourceUrl"],
        path,
        mapping,
    )
    return recorded, mapping
