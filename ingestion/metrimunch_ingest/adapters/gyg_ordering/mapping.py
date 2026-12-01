"""Matches GYG's ordering-site menu to our GYG items and works out their prices.

Our items come from GYG's nutrition guide; the ordering site names things a
little differently and prices each filling and heat combination as its own
product. For each of our sizes this finds the ordering-site category (from the
table below), takes the price of the standard build as the base price, and
prices each option as the difference it makes:

- a filling or heat choice: the combination's price minus the base price
- an extra or swap: the price the ordering site charges for that modifier

Anything without a clear counterpart is reported as unmatched rather than
guessed.
"""

from __future__ import annotations

import re
import unicodedata
from dataclasses import dataclass

from metrimunch_ingest.adapters.gyg_ordering.snapshot import (
    Category,
    MenuSnapshot,
    Modifier,
    Product,
)
from metrimunch_ingest.ordering import Mapping, Option, PricedSubject, Variant, cents


@dataclass(frozen=True)
class Placement:
    """Where one of our sizes sits on the ordering menu."""

    category: str | None = None
    product: str | None = None
    # Choices the item always comes with, e.g. a side's size.
    fixed: tuple[tuple[str, str], ...] = ()


def _sized(regular: str, mini: str) -> dict[str, Placement]:
    return {"regular": Placement(category=regular), "mini": Placement(category=mini)}


def _sizes(category: str, sizes: dict[str, str], **fixed: str) -> dict[str, Placement]:
    """A side sold in sizes: our size slug -> the ordering site's size name."""
    return {
        ours: Placement(category=category, fixed=(("Size", theirs), *fixed.items()))
        for ours, theirs in sizes.items()
    }


MEDIUM_LARGE = {"medium": "Medium", "large": "Large"}

# Our item slug -> size slug -> where it is on the ordering menu.
PLACEMENTS: dict[str, dict[str, Placement]] = {
    "bowl": _sized("Bowls", "Mini Bowls"),
    "burrito": _sized("Burritos", "Mini Burritos"),
    "cali-burrito": _sized("Cali Burrito", "Mini Cali Burrito"),
    "caesar-burrito": _sized("Caesar Burrito", "Mini Caesar Burrito"),
    "caesar-cali-burrito": _sized("Caesar Cali Burrito", "Mini Caesar Cali Burrito"),
    "caesar-salad": _sized("Caesar Salad", "Mini Caesar Salad"),
    "enchilada": _sized("Enchiladas", "Mini Enchiladas"),
    "nachos": _sized("Nachos", "Mini Nachos"),
    "nacho-fries": _sized("Nacho Fries", "Mini Nacho Fries"),
    "quesadilla": {"regular": Placement(category="Quesadilla")},
    "quesadilla-plus": {"regular": Placement(category="Quesadilla Plus")},
    "crispy-chicken-tender-cali-burrito": {
        "mini": Placement(category="Mini Cali Burrito", fixed=(("Filling", "Chicken Tender"),))
    },
    "little-gs-bowl": {"regular": Placement(category="Little G Bowl")},
    "little-gs-burrito": {"regular": Placement(category="Little G Burritos")},
    "little-gs-nachos": {"regular": Placement(category="Little G Nachos")},
    "guacamole": _sizes("Side of Guacamole", MEDIUM_LARGE),
    "pico-de-gallo": _sizes("Side of Pico de Gallo", MEDIUM_LARGE),
    "tomatillo-salsa": _sizes("Side of Tomatillo", MEDIUM_LARGE),
    "queso-plain": _sizes("Side of Queso", MEDIUM_LARGE, **{"Spice Level": "Plain"}),
    "queso-mild": _sizes("Side of Queso", MEDIUM_LARGE, **{"Spice Level": "Mild"}),
    "queso-spicy": _sizes("Side of Queso", MEDIUM_LARGE, **{"Spice Level": "Spicy"}),
    "corn-chips-with-medium-guac": {
        "regular": Placement(category="Side of Guacamole and Chips", fixed=(("Size", "Medium"),))
    },
    "corn-chips-with-large-guac": {
        "regular": Placement(category="Side of Guacamole and Chips", fixed=(("Size", "Large"),))
    },
    "fries-chipotle-seasoning": _sizes(
        "Fries", {"medium": "Medium", "large": "Large", "family-fries": "Family"}
    ),
    "queso-fries-plain": _sizes(
        "Queso (Cheese) Fries", {"large": "Large"}, **{"Spice Level": "Plain"}
    ),
    "queso-fries-mild": _sizes(
        "Queso (Cheese) Fries", {"large": "Large"}, **{"Spice Level": "Mild"}
    ),
    "queso-fries-spicy": _sizes(
        "Queso (Cheese) Fries", {"large": "Large"}, **{"Spice Level": "Spicy"}
    ),
    # The ordering site sells tenders with a dipping sauce; every sauce costs the same.
    "crispy-chicken-tenders-2-tenders": {
        "regular": Placement(category="2 x Crispy Chicken Tenders", fixed=(("Filling", "Ketchup"),))
    },
    "crispy-chicken-tenders-3-tenders": {
        "regular": Placement(category="3 x Crispy Chicken Tenders", fixed=(("Filling", "Ketchup"),))
    },
    "crispy-chicken-tenders-fries-and-tenders": {
        "regular": Placement(
            category="Crispy Chicken Tenders and Fries", fixed=(("Filling", "Ketchup"),)
        )
    },
    "churros-with-chocolate-sauce": {
        "regular": Placement(category="Churros", fixed=(("Churros Fillings", "Chocolate Sauce"),))
    },
    "churros-with-dulce-de-leche": {
        "regular": Placement(category="Churros", fixed=(("Churros Fillings", "Dulce de Leche"),))
    },
    "sundae-with-chocolate-sauce": {
        "large": Placement(category="GYG Sundae", fixed=(("Filling", "Chocolate Sauce"),))
    },
    "sundae-with-dulce-de-leche": {
        "large": Placement(category="GYG Sundae", fixed=(("Filling", "Dulce de Leche"),))
    },
    "churro-sundae-with-chocolate-sauce": {
        "regular": Placement(category="Churro Sundae", fixed=(("Filling", "Chocolate Sauce"),))
    },
    "churro-sundae-with-dulce-de-leche": {
        "regular": Placement(category="Churro Sundae", fixed=(("Filling", "Dulce de Leche"),))
    },
    "soft-serve-cone": {"regular": Placement(product="Soft Serve Cone")},
    "corn-chips": {"regular": Placement(product="Corn Chips")},
    "sour-cream": {"regular": Placement(product="Side of Sour Cream")},
    "chipotle-mayo": {"regular": Placement(product="Side of Chipotle Mayo")},
    "herb-mayo": {"regular": Placement(product="Side of Herb Mayo (VG)")},
    "brown-rice": {"regular": Placement(product="Side of Brown Rice")},
    "white-rice": {"regular": Placement(product="Side of White Rice")},
    "black-beans": {"regular": Placement(product="Side of Black Beans")},
    "little-gs-apple": {"regular": Placement(product="Apple")},
}

# Our option groups that are priced by the ordering site's product choices.
CHOICE_TAGS = {"filling": "Filling", "heat": "Spice Level"}

# Our wording -> the ordering site's, after normalising both.
ALIASES = {
    "sauteed vegetables with guacamole": "sauteed vegetables with guac",
    "crispy chicken tenders": "chicken tender",
    "queso (mild)": "queso",
    "queso (plain)": "queso",
    "queso (spicy)": "queso",
    "swap white rice for brown rice": "swap rice for brown rice",
    "crispy chicken tender (1)": "1 x chicken tender",
    "swap white rice for cos lettuce": "swap rice for cos lettuce",
}


def normalise(text: str) -> str:
    """Lower case, no accents, "[VG]" written as "(vg)", single spaces."""
    plain = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode()
    plain = plain.lower().replace("[", "(").replace("]", ")")
    return re.sub(r"\s+", " ", plain).strip()


def _price_for(category: Category, wanted: dict[str, str]) -> tuple[Product | None, str]:
    """The product with these choices, if exactly one price fits. Returns it and a reason if not."""
    tags = category.product_tags()
    want = {name: normalise(ALIASES.get(normalise(v), v)) for name, v in wanted.items()}
    matches = [
        product
        for product in category.products
        if product.price is not None
        and all(normalise(tags.get(product.id, {}).get(n, "")) == v for n, v in want.items())
    ]
    if not matches:
        return None, f"no product with {wanted}"
    if len({product.price for product in matches}) > 1:
        return None, f"several prices for {wanted}"
    return matches[0], ""


def _modifiers_by_name(category: Category, base: Product) -> dict[str, Modifier]:
    """
    Add-on prices by normalised name. The add-ons offered on the standard build come first
    (adding brisket to a chicken bowl costs more than extra brisket on a brisket bowl); others
    come from the whole category, leaving out a name that has two different prices there.
    """
    offered = set(base.add_filling) | set(base.add_modifier)
    on_base = {
        normalise(m.name): m for m in category.modifiers if m.id in offered and m.price is not None
    }
    found: dict[str, Modifier] = {}
    ambiguous: set[str] = set()
    for modifier in category.modifiers:
        if modifier.price is None:
            continue
        name = normalise(modifier.name)
        if name in found and found[name].price != modifier.price:
            ambiguous.add(name)
        found.setdefault(name, modifier)
    return {**{name: m for name, m in found.items() if name not in ambiguous}, **on_base}


def _choice_options(variant: Variant) -> dict[str, list[Option]]:
    return {group: [o for o in variant.options if o.group == group] for group in CHOICE_TAGS}


def standard_build(
    snapshot: MenuSnapshot, variant: Variant
) -> tuple[Category, Product, dict[str, str]] | str:
    """The ordering-site product for this size's standard build, or why there isn't one."""
    placement = PLACEMENTS.get(variant.item, {}).get(variant.size)
    if placement is None or placement.category is None:
        return "not on the ordering menu"
    category = snapshot.category(placement.category)
    if category is None:
        return f"'{placement.category}' not on this store's menu"
    standard = dict(placement.fixed)
    for group, options in _choice_options(variant).items():
        default = next((o for o in options if o.is_default), None)
        if default is not None:
            standard[CHOICE_TAGS[group]] = default.label
    base, reason = _price_for(category, standard)
    if base is None or base.price is None:
        return reason
    return category, base, standard


def map_variant(snapshot: MenuSnapshot, variant: Variant) -> Mapping:
    result = Mapping()
    label = f"{variant.item}/{variant.size}"
    placement = PLACEMENTS.get(variant.item, {}).get(variant.size)
    if placement is None:
        result.unmatched.append(f"{label}: not on the ordering menu")
        return result

    if placement.product is not None:
        product = snapshot.standalone(placement.product)
        if product is None or product.price is None:
            result.unmatched.append(f"{label}: '{placement.product}' not on this store's menu")
            return result
        result.prices.append(
            PricedSubject("menu_item_variant", label, cents(product.price), product.name)
        )
        return result

    found = standard_build(snapshot, variant)
    if isinstance(found, str):
        result.unmatched.append(f"{label}: {found}")
        return result
    category, base, standard = found
    assert base.price is not None
    result.prices.append(
        PricedSubject(
            "menu_item_variant", label, cents(base.price), f"{category.name}: {base.name}"
        )
    )

    for group, options in _choice_options(variant).items():
        for option in options:
            if option.is_default:
                continue
            product, reason = _price_for(category, {**standard, CHOICE_TAGS[group]: option.label})
            path = f"{label}/{option.group}/{option.slug}"
            if product is None or product.price is None:
                result.unmatched.append(f"{path}: {reason}")
                continue
            result.prices.append(
                PricedSubject(
                    "modifier_option",
                    path,
                    cents(product.price) - cents(base.price),
                    f"{category.name}: {product.name}",
                )
            )

    modifiers = _modifiers_by_name(category, base)
    for option in variant.options:
        if option.group in CHOICE_TAGS:
            continue
        path = f"{label}/{option.group}/{option.slug}"
        if option.action == "remove":
            # Leaving something out is free on the ordering site.
            result.prices.append(PricedSubject("modifier_option", path, 0, option.label))
            continue
        wanted = normalise(option.label)
        if option.action == "add":
            wanted = re.sub(r"^extra ", "", wanted)
        wanted = ALIASES.get(wanted, wanted)
        modifier = modifiers.get(wanted)
        if modifier is None or modifier.price is None:
            result.unmatched.append(
                f"{path}: no single '{option.label}' price on the ordering menu"
            )
            continue
        result.prices.append(
            PricedSubject("modifier_option", path, cents(modifier.price), modifier.name)
        )
    return result


def map_menu(snapshot: MenuSnapshot, variants: list[Variant]) -> Mapping:
    combined = Mapping()
    for variant in variants:
        combined.extend(map_variant(snapshot, variant))
    return combined
