"""Reads the guide's "Sauces & Guacamole" and "Corn Chips, Chips & Guacamole" tables.

Each sauce has four columns: per 100 g, per serve on the smaller range, per
serve on a burrito, bowl or nachos, and per serve on chips (Verde's last
column is "as a side"). Guacamole has per 100 g, per serve on a single taco,
and per serve on all other products.
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from pathlib import Path

from metrimunch_ingest.extract.pdf_lines import read_lines
from metrimunch_ingest.models import Nutrients

SAUCES = ("Basilo", "Chipotle", "Garlic", "Red Chilli", "Secret BBQ", "Trezigo", "Verde")
ROWS = {
    "Protein": "protein_g",
    "Fat, total": "fat_total_g",
    "saturated": "fat_saturated_g",
    "Carbohydrate": "carbohydrate_g",
    "sugar": "sugars_g",
    "Sodium": "sodium_mg",
}
_NUMBER = re.compile(r"(\d+(?:\.\d+)?)\s*(?:kJ|kcal|mg|g)\b")


@dataclass(frozen=True)
class Serve:
    nutrients: Nutrients
    locator: str


@dataclass
class SauceTable:
    # Sauce name -> "small" or "regular" -> its serve.
    sauces: dict[str, dict[str, Serve]]
    # "taco" or "other" -> a serve of guacamole.
    guacamole: dict[str, Serve]


def _columns(lines: list[str]) -> list[dict[str, float]]:
    """The values in a block's rows, one dict per column."""
    columns: list[dict[str, float]] = []
    for text in lines:
        values = [float(n) for n in _NUMBER.findall(text)]
        if text.rstrip().endswith("kJ") and not columns:
            columns = [{"energy_kj": v} for v in values]
            continue
        key = (
            "energy_kcal"
            if text.startswith("Energy")
            else next((v for k, v in ROWS.items() if text.startswith(k)), None)
        )
        if key and columns:
            for column, value in zip(columns, values, strict=False):
                column[key] = value
        if key == "sodium_mg":
            break  # The block's last row; anything after belongs to another table.
    return columns


def read_sauces(pdf_path: Path) -> SauceTable:
    lines = read_lines(pdf_path)
    sauces: dict[str, dict[str, Serve]] = {}
    guacamole: dict[str, Serve] = {}

    blocks: list[tuple[list[str], int, list[str]]] = []
    for line in lines:
        text = line.text.strip()
        names = [name for name in SAUCES if name in text] if text.startswith(SAUCES) else []
        if names or text.startswith("Guacamole "):
            blocks.append((names or ["Guacamole"], line.page, []))
        elif blocks:
            blocks[-1][2].append(text)

    for names, page, block in blocks:
        columns = _columns(block)
        if names == ["Guacamole"]:
            if len(columns) >= 3:
                guacamole["taco"] = Serve(
                    Nutrients(**columns[1]), f"p{page} · Guacamole · per serve on single taco"
                )
                guacamole["other"] = Serve(
                    Nutrients(**columns[2]),
                    f"p{page} · Guacamole · per serve on all other products",
                )
            continue
        for index, name in enumerate(names):
            mine = columns[index * 4 : index * 4 + 4]
            if len(mine) < 3:
                continue
            sauces[name] = {
                "small": Serve(
                    Nutrients(**mine[1]), f"p{page} · {name} · per serve on smaller range"
                ),
                "regular": Serve(
                    Nutrients(**mine[2]), f"p{page} · {name} · per serve on burrito, bowl, nachos"
                ),
            }
    return SauceTable(sauces=sauces, guacamole=guacamole)
