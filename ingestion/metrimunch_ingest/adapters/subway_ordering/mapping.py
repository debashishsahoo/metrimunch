"""Matches Subway's ordering-site menu to our Subway items and prices them.

Our items come from Subway's nutrition guide ("Chicken Strips Sub", 6-inch);
the ordering site lists the same product by name ("Chicken Strips") with a
price per size and a price per add-on per size. Most of a Subway build is
free to change (bread, cheese choice, salads, sauces); what costs extra is in
the "Extra" group: double meat, bacon, avocado, double cheese.
"""

from __future__ import annotations

import re
import unicodedata

from metrimunch_ingest.adapters.subway_ordering.snapshot import MenuSnapshot, Product
from metrimunch_ingest.ordering import Mapping, Option, PricedSubject, Variant, cents

SIX_INCH = "Subway 6-Inch®"

# Our size slug, by the kind of item, -> the ordering site's size name.
SIZE_LABELS: dict[str, dict[str, str]] = {
    "sub": {"6-inch": SIX_INCH, "6-inch-sub": SIX_INCH},
    "wrap": {"regular": "Regular", "large": "Large", "wrap": "Regular"},
    "salad": {"regular": "Small", "large": "Large"},
}

# Breakfast items whose names differ between the nutrition guide and the ordering site.
NAMES: dict[str, tuple[str, str]] = {
    "bacon-egg-and-cheese": ("sub", "Bacon Egg & Cheese"),
    "classic-ham-and-egg": ("sub", "Ham & Egg"),
    "steak-and-egg-brekkie": ("sub", "Steak & Egg Brekkie Sub"),
    "mexican-style-brekkie": ("wrap", "Mexican-Style Brekkie"),
    "spinach-and-egg": ("wrap", "Spinach & Egg"),
}

# Our option wording -> the ordering site's, after normalising both.
ALIASES = {
    "italian herbs and cheese bread": "italian herb and cheese bread",
    "wrap flour regular": "plain wrap",
    "wrap gluten free": "gluten free wrap",
    "wrap multigrain flour": "multigrain wrap",
}


def normalise(text: str) -> str:
    """Lower case, no accents or marks, "&" as "and", "(I)" dropped, single spaces."""
    plain = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode().lower()
    plain = plain.replace("&", " and ").replace("(i)", " ")
    plain = re.sub(r"[^a-z0-9 ]+", " ", plain.replace(".", ""))
    return re.sub(r"\s+", " ", plain).strip()


def _kind_and_name(variant: Variant) -> tuple[str, str] | None:
    if variant.item in NAMES:
        return NAMES[variant.item]
    for suffix, kind in ((" Sub", "sub"), (" Wrap", "wrap"), (" Salad", "salad")):
        if variant.name.endswith(suffix):
            return kind, variant.name.removesuffix(suffix)
    return None


def _find(snapshot: MenuSnapshot, name: str, size_label: str) -> Product | None:
    wanted = normalise(name)
    for product in snapshot.products:
        if normalise(product.name) == wanted and product.size(size_label) is not None:
            return product
    return None


def _named(add_ons: dict[str, float], label: str) -> float | None:
    wanted = normalise(label)
    wanted = ALIASES.get(wanted, wanted)
    return next((price for name, price in add_ons.items() if normalise(name) == wanted), None)


def _all_free(add_ons: dict[str, float]) -> bool:
    return bool(add_ons) and all(price == 0 for price in add_ons.values())


def _option_price(product: Product, build: str, variant: Variant, option: Option) -> float | None:
    extras = product.add_ons("Extra", build)
    if option.action == "remove":
        return 0  # Leaving something off never changes the price.
    if option.group == "add-meat":
        return extras.get("Smoky Bacon" if "bacon" in normalise(option.label) else "Pepperoni")
    if option.group == "extra-protein":
        if "bacon" in normalise(option.label):
            return extras.get("Smoky Bacon")
        return extras.get("Double Meat (Selected Meat only)")
    if option.group == "cheese":
        comes_with_cheese = any(
            o.group == "cheese" and o.action == "remove" for o in variant.options
        )
        # Choosing a cheese is free; a second one is "Double Cheese".
        return extras.get("Double Cheese") if comes_with_cheese else 0
    if option.group == "salad":
        # Avocado, beetroot and pineapple are paid extras; other salads are free.
        paid = _named(extras, option.label)
        if paid is not None:
            return paid
        return 0 if _all_free(product.add_ons("Vegetable", build)) else None
    if option.group == "sauces":
        return 0 if _all_free(product.add_ons("Sauce", build)) else None
    if option.group in ("bread", "wrap"):
        return _named(product.add_ons("Bread", build), option.label)
    return None


def map_variant(snapshot: MenuSnapshot, variant: Variant) -> Mapping:
    result = Mapping()
    found = _kind_and_name(variant)
    size_label = SIZE_LABELS.get(found[0], {}).get(variant.size) if found else None
    product = _find(snapshot, found[1], size_label) if found and size_label else None
    if found is None or size_label is None or product is None:
        result.unmatched.append(f"{variant.path}: not on the ordering menu")
        return result
    size = product.size(size_label)
    assert size is not None
    result.prices.append(
        PricedSubject(
            "menu_item_variant", variant.path, cents(size.price), f"{product.name}, {size.label}"
        )
    )
    for option in variant.options:
        if option.is_default:
            continue
        price = _option_price(product, size.build, variant, option)
        path = variant.option_path(option)
        if price is None:
            result.unmatched.append(f"{path}: no price for '{option.label}'")
            continue
        result.prices.append(
            PricedSubject("modifier_option", path, cents(price), f"{product.name}: {option.label}")
        )
    return result


def map_menu(snapshot: MenuSnapshot, variants: list[Variant]) -> Mapping:
    combined = Mapping()
    for variant in variants:
        combined.extend(map_variant(snapshot, variant))
    return combined
