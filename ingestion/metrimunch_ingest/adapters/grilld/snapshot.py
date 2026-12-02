"""The shape of a snapshot of one Grill'd restaurant's ordering menu.

`capture/grilld-ordering.js` writes it. Nutrition comes as the app's table:
rows of [label, per serve, % daily intake, per 100 g], e.g.
["Energy", "2530kJ", "29.1%", "996.1kJ"].
"""

from __future__ import annotations

import re
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

from metrimunch_ingest.models import Nutrients

ROWS = {
    "energy": "energy_kj",
    "protein": "protein_g",
    "total fat": "fat_total_g",
    "saturated fat": "fat_saturated_g",
    "carbohydrate": "carbohydrate_g",
    "sugars": "sugars_g",
    "dietary fibre": "fibre_g",
    "sodium": "sodium_mg",
}
_AMOUNT = re.compile(r"^\s*(\d+(?:\.\d+)?)\s*(kJ|g|mg)?\s*$", re.IGNORECASE)


class _Model(BaseModel):
    model_config = ConfigDict(frozen=True, extra="ignore")


def table_values(table: list[list[str]], column: int) -> dict[str, float] | None:
    """One column of a nutrition table as our nutrients; None if energy is missing."""
    values: dict[str, float] = {}
    for row in table[1:]:
        key = ROWS.get(row[0].strip().lower()) if row else None
        if key is None or len(row) <= column:
            continue
        match = _AMOUNT.match(row[column])
        if match:
            values[key] = float(match.group(1))
    return values if "energy_kj" in values else None


def nutrients(values: dict[str, float]) -> Nutrients:
    """Grill'd publishes kJ only; kcal is calculated (and flagged as such where stored)."""
    return Nutrients(**values, energy_kcal=round(values["energy_kj"] / 4.184, 1))


class Option(_Model):
    id: int
    title: str
    price_in_cents: int | None = Field(default=None, alias="priceInCents")
    kilojoules: float | None = None
    table: list[list[str]] | None = None


class Choice(_Model):
    title: str
    min: int | None = None
    max: int | None = None
    items: list[Option]


class Detail(_Model):
    choices: list[Choice] = Field(default_factory=list)
    extras: list[Option] = Field(default_factory=list)
    additions: list[Option] = Field(default_factory=list)
    subtractions: list[Option] = Field(default_factory=list)


class Item(_Model):
    id: int
    title: str
    category: str
    description: str | None = None
    price_in_cents: int | None = Field(default=None, alias="priceInCents")
    kilojoules: float | None = None
    table: list[list[str]] | None = None
    detail: Detail | None = None


class GrilldSnapshot(_Model):
    chain: str
    store: str
    store_id: int = Field(alias="storeId")
    address: str | None = None
    captured_at: datetime = Field(alias="capturedAt")
    source_url: str = Field(alias="sourceUrl")
    items: list[Item]
