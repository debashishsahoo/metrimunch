"""The shape of a snapshot of Mad Mex's Nutritional Calculator.

`capture/madmex-calculator.js` writes it from the calculator page: each menu
item with its standard ingredients, and each ingredient's per-serve and
per-100 g values as the calculator holds them (as text, exactly as published).
"""

from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

# The calculator's field names -> ours.
FIELDS = {
    "energy": "energy_kj",
    "calories": "energy_kcal",
    "protein": "protein_g",
    "fat_total": "fat_total_g",
    "fat_saturated": "fat_saturated_g",
    "carbohydrate": "carbohydrate_g",
    "sugar": "sugars_g",
    "sodium": "sodium_mg",
}


class _Model(BaseModel):
    model_config = ConfigDict(frozen=True, extra="ignore")


class Ingredient(_Model):
    name: str
    category: str  # fillings, ingredients (salsas and guac), extras, dulce (sides and desserts)
    size: str  # regular or small
    per_serving: dict[str, str | None] = Field(alias="perServing")
    per_100g: dict[str, str | None] = Field(alias="per100g")

    def values(self, per_100g: bool = False) -> dict[str, float] | None:
        """Our nutrient names -> values; None if any value is missing or unreadable."""
        source = self.per_100g if per_100g else self.per_serving
        values: dict[str, float] = {}
        for theirs, ours in FIELDS.items():
            text = (source.get(theirs) or "").strip()
            try:
                values[ours] = float(text)
            except ValueError:
                return None
        return values

    def grams(self) -> float | None:
        """The serve's weight, from its per-serve and per-100 g energy."""
        serve, hundred = self.values(), self.values(per_100g=True)
        if not serve or not hundred or not hundred["energy_kj"]:
            return None
        return serve["energy_kj"] / hundred["energy_kj"] * 100


class Product(_Model):
    name: str
    size: str
    ingredients: list[str]


class CalculatorSnapshot(_Model):
    chain: str
    captured_at: datetime = Field(alias="capturedAt")
    source_url: str = Field(alias="sourceUrl")
    products: list[Product]
    ingredients: list[Ingredient]

    def ingredient(self, name: str) -> Ingredient | None:
        return next((i for i in self.ingredients if i.name == name), None)
