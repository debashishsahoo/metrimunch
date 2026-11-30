"""Turning an Open Food Facts product into MetriMunch's records.

Open Food Facts is crowd-sourced, so everything here is stored as
third-party data and checked by the same nutrition rules as official
sources. Anything that can't be read confidently (an unparseable pack size,
missing energy) is reported rather than guessed.
"""

from __future__ import annotations

import hashlib
import json
import re
from dataclasses import dataclass
from typing import Any, Literal

from metrimunch_ingest.models import Nutrients, NutritionFact, Record, ServingUnit
from metrimunch_ingest.slugs import slugify

BeverageType = Literal["beer", "cider", "wine", "spirit", "premix", "other"]


@dataclass(frozen=True)
class Category:
    """Where an imported product goes in MetriMunch's categories."""

    slug: str
    name: str
    parent_slug: str
    parent_name: str
    beverage_type: BeverageType | None = None


# The categories the curated list may use. Adding one is a code change, on purpose.
CATEGORIES: dict[str, Category] = {
    category.slug: category
    for category in [
        Category("high-protein-yoghurt", "High-protein yoghurt", "dairy", "Dairy"),
        Category("yoghurt", "Yoghurt", "dairy", "Dairy"),
        Category("milk", "Milk", "dairy", "Dairy"),
        Category("cottage-cheese", "Cottage cheese", "dairy", "Dairy"),
        Category("protein-bars", "Protein bars", "snacks", "Snacks"),
        Category("muesli-bars", "Muesli bars", "snacks", "Snacks"),
        Category("protein-drinks", "Protein drinks", "drinks", "Drinks"),
        Category("breakfast-cereals", "Breakfast cereals", "pantry", "Pantry"),
        Category("tinned-fish", "Tinned fish", "pantry", "Pantry"),
        Category("beer", "Beer", "alcohol", "Alcohol", "beer"),
        Category("cider", "Cider", "alcohol", "Alcohol", "cider"),
    ]
}


class Pack(Record):
    units_per_pack: int
    unit_quantity: float
    unit_measure: ServingUnit
    description: str


class ProductRecord(Record):
    barcode: str
    name: str
    brand: str
    category_slug: str
    pack: Pack
    serving_quantity: float | None
    serving_unit: ServingUnit | None
    facts: list[NutritionFact]
    abv_percent: float | None
    product_url: str
    # Changes when anything we use changes, so unchanged products are skipped.
    content_hash: str

    @property
    def product_slug(self) -> str:
        return slugify(f"{self.brand} {self.name}")

    @property
    def variant_slug(self) -> str:
        return slugify(f"{self.brand} {self.name} {self.pack.description}")


class UnusableProductError(Exception):
    """The product can't be imported as it is; the message says why."""


# "170 g", "4 x 160 g", "6 × 375 ml", "1.5 l", "1 Litre", "500 grams", "400 g e"
# (the ℮ estimated-sign mark). Units are matched longest first.
PACK_PATTERN = re.compile(
    r"^\s*(?:(?P<count>\d+)\s*[x×*]\s*)?(?P<amount>\d+(?:[.,]\d+)?)\s*"
    r"(?P<unit>kilograms?|kg|grams?|gm|g|millilitres?|milliliters?|ml|cl|litres?|liters?|lt|l)\b",
    re.IGNORECASE,
)
UNIT_FACTORS: dict[str, tuple[float, ServingUnit]] = {
    "g": (1, "g"),
    "gm": (1, "g"),
    "gram": (1, "g"),
    "kg": (1000, "g"),
    "kilogram": (1000, "g"),
    "ml": (1, "ml"),
    "millilitre": (1, "ml"),
    "milliliter": (1, "ml"),
    "cl": (10, "ml"),
    "l": (1000, "ml"),
    "lt": (1000, "ml"),
    "litre": (1000, "ml"),
    "liter": (1000, "ml"),
}


def parse_pack(text: str | None) -> Pack:
    match = PACK_PATTERN.match(text or "")
    if not match:
        raise UnusableProductError(f"Pack size {text!r} isn't in a form we can read.")
    count = int(match["count"] or 1)
    # "grams" and "litres" are the same units as "gram" and "litre".
    factor, unit = UNIT_FACTORS[match["unit"].lower().removesuffix("s")]
    amount = float(match["amount"].replace(",", ".")) * factor
    description = f"{count} × {amount:g} {unit}" if count > 1 else f"{amount:g} {unit}"
    return Pack(
        units_per_pack=count, unit_quantity=amount, unit_measure=unit, description=description
    )


def _number(value: Any) -> float | None:
    if isinstance(value, bool):
        return None
    if isinstance(value, int | float):
        return float(value)
    if isinstance(value, str):
        try:
            return float(value)
        except ValueError:
            return None
    return None


def _nutrients(nutriments: dict[str, Any], suffix: str) -> Nutrients:
    sodium_g = _number(nutriments.get(f"sodium{suffix}"))
    return Nutrients(
        energy_kj=_number(nutriments.get(f"energy-kj{suffix}")),
        energy_kcal=_number(nutriments.get(f"energy-kcal{suffix}")),
        protein_g=_number(nutriments.get(f"proteins{suffix}")),
        carbohydrate_g=_number(nutriments.get(f"carbohydrates{suffix}")),
        sugars_g=_number(nutriments.get(f"sugars{suffix}")),
        fat_total_g=_number(nutriments.get(f"fat{suffix}")),
        fat_saturated_g=_number(nutriments.get(f"saturated-fat{suffix}")),
        fibre_g=_number(nutriments.get(f"fiber{suffix}")),
        # Open Food Facts stores sodium in grams; labels and MetriMunch use milligrams.
        sodium_mg=None if sodium_g is None else round(sodium_g * 1000, 1),
    )


def _source_values(nutriments: dict[str, Any], suffix: str) -> dict[str, str]:
    return {
        key: str(value)
        for key, value in sorted(nutriments.items())
        if key.endswith(suffix) and isinstance(value, int | float | str)
    }


def _serving(product: dict[str, Any]) -> tuple[float | None, ServingUnit | None]:
    quantity = _number(product.get("serving_quantity"))
    unit = str(product.get("serving_quantity_unit") or "").lower()
    if quantity is None or quantity <= 0:
        return None, None
    if unit in ("g", "ml"):
        return quantity, unit  # type: ignore[return-value]
    # Older records give the unit only in the free-text serving size.
    size = str(product.get("serving_size") or "").lower()
    if re.search(r"\d\s*ml\b", size):
        return quantity, "ml"
    if re.search(r"\d\s*g\b", size):
        return quantity, "g"
    return None, None


def content_hash(product: dict[str, Any]) -> str:
    """A fingerprint of the fields we import, ignoring everything else in the record."""
    used = {
        key: product.get(key)
        for key in (
            "product_name",
            "product_name_en",
            "brands",
            "quantity",
            "serving_size",
            "serving_quantity",
            "nutrition_data_per",
            "nutriments",
        )
    }
    return hashlib.sha256(json.dumps(used, sort_keys=True, default=str).encode()).hexdigest()


def tidy_brand(brand: str) -> str:
    """Brands are sometimes stored as tags ("pure-blonde", "james-boag-s"); turn those back into names."""
    if re.fullmatch(r"[a-z0-9]+(-[a-z0-9]+)+", brand):
        words = re.sub(r"-s(?=-|$)", "'s", brand).split("-")
        return " ".join(word.capitalize() for word in words)
    return _calm_capitals(brand)


def tidy_name(name: str, brand: str) -> str:
    """Drops a repeated brand from the front of a name, and calms an all-capitals one.

    Only those two patterns are touched, so a deliberately styled name stays as it is.
    """
    if name.lower().startswith(brand.lower() + " "):
        name = name[len(brand) + 1 :].strip()
    return _calm_capitals(name)


def _calm_capitals(text: str) -> str:
    """ "PURE BLONDE" -> "Pure Blonde". Short ones ("XXXX", "BSC") are usually deliberate."""
    letters = [character for character in text if character.isalpha()]
    if len(letters) > 4 and all(character.isupper() for character in letters):
        return text.title()
    return text


def map_product(product: dict[str, Any], category_slug: str) -> ProductRecord:
    category = CATEGORIES.get(category_slug)
    if category is None:
        raise UnusableProductError(f"Unknown category {category_slug!r}.")
    barcode = str(product.get("code") or "")
    brand = tidy_brand(str(product.get("brands") or "").split(",")[0].strip())
    name = tidy_name(
        str(product.get("product_name_en") or product.get("product_name") or "").strip(), brand
    )
    if not name or not brand:
        raise UnusableProductError("No product name or brand.")

    pack = parse_pack(product.get("quantity"))
    nutriments = product.get("nutriments")
    if not isinstance(nutriments, dict) or not nutriments:
        raise UnusableProductError(
            "No ABV or nutrition recorded." if category.beverage_type else "No nutrition panel."
        )

    # Liquids are labelled per 100 ml in Australia; Open Food Facts keys both as "_100g".
    basis: Literal["per_100g", "per_100ml"] = (
        "per_100ml" if pack.unit_measure == "ml" else "per_100g"
    )
    per_100 = _nutrients(nutriments, "_100g")
    is_alcohol = category.beverage_type is not None
    if per_100.energy_kj is None and not is_alcohol:
        # Alcoholic drinks are exempt from nutrition panels, so only they may lack energy.
        raise UnusableProductError("No energy value per 100.")

    serving_quantity, serving_unit = _serving(product)
    locator = f"Open Food Facts product {barcode}"
    facts = [
        NutritionFact(
            basis=basis,
            nutrients=per_100,
            serving_quantity=serving_quantity,
            serving_unit=serving_unit,
            source_locator=locator,
            source_values=_source_values(nutriments, "_100g"),
            verification_status="third_party",
        )
    ]

    abv = _number(nutriments.get("alcohol_100g")) if is_alcohol else None
    if is_alcohol and (abv is None or not 0 < abv < 70):
        raise UnusableProductError("No usable alcohol content (ABV).")

    return ProductRecord(
        barcode=barcode,
        name=name,
        brand=brand,
        category_slug=category_slug,
        pack=pack,
        serving_quantity=serving_quantity,
        serving_unit=serving_unit,
        facts=facts,
        abv_percent=abv,
        product_url=f"https://world.openfoodfacts.org/product/{barcode}",
        content_hash=content_hash(product),
    )
