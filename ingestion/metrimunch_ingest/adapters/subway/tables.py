"""Reads the rows of Subway Australia's nutrition guide.

The guide is one long table in sections (subs, wraps, salads, breads,
proteins, sauces...), printed twice: per serve, then per 100 g. A row is a
name, an optional recipe in brackets that can run over several lines, and
ten numbers that may sit on any of those lines. Rows are assembled line by
line, using the ten trailing numbers to recognise where values are.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from pathlib import Path
from typing import Literal

from metrimunch_ingest.extract.pdf_lines import Line, is_number, read_lines

Basis = Literal["per_serving", "per_100g"]

# Column order as printed: serve size, kJ, kcal, protein, fat, sat fat, carbs, sugars, fibre, sodium.
COLUMNS = (
    "serving_g",
    "energy_kj",
    "energy_kcal",
    "protein_g",
    "fat_total_g",
    "fat_saturated_g",
    "carbohydrate_g",
    "sugars_g",
    "fibre_g",
    "sodium_mg",
)

# Section headings, matched at the start of a line, to section keys.
SECTIONS: tuple[tuple[str, str], ...] = (
    ("Subway 6-Inch® Subs", "subs"),
    ("Subway® Subs", "subs"),
    ("Wraps (on regular flour wrap)", "wraps-regular"),
    ("Wraps (on large flour wrap)", "wraps-large"),
    ("Salads (regular", "salads-regular"),
    ("Salads (large", "salads-large"),
    ("Mini Subs", "mini-subs"),
    ("Breakfast Subs", "breakfast-subs"),
    ("Breakfast Wraps", "breakfast-wraps"),
    ("Breakfast", "breakfast"),
    ("Sides & Snacks", "sides"),
    ("Cookies", "cookies"),
    ("Smoothies", "smoothies"),
    ("Breads", "breads"),
    ("Meat, Poultry", "proteins"),
    ("Sauces & Dressings", "sauces"),
    ("Cheeses", "cheeses"),
    ("Vegetables", "vegetables"),
    ("Toppings", "toppings"),
    ("Seasonings", "seasonings"),
)

# Lines that are page furniture, not rows.
BOILERPLATE = (
    "AUSTRALIA NUTRITION INFORMATION",
    "Serving Size",
    "Double values",
    "Selected locations only",
    "Amount on",
    "Nutrition information compiled",
    "The nutrition information listed",
    "supplier, region",
    "Our gluten free",
    "chances of cross",
    "dietary needs",
    "Seafood Origin",
)
_EFFECTIVE = re.compile(
    r"\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+(20\d{2})\b"
)


@dataclass
class Row:
    section: str
    name: str
    basis: Basis
    page: int
    description: str = ""
    values: dict[str, float] = field(default_factory=dict)

    @property
    def locator(self) -> str:
        return f"p{self.page} · {self.section} · {self.name}"


def _trailing_numbers(line: Line) -> tuple[list[str], list[float]] | None:
    """Splits a line into its label words and ten trailing numbers, if it ends with ten numbers."""
    texts = [word.text for word in line.words]
    if len(texts) < len(COLUMNS) or not all(is_number(t) for t in texts[-len(COLUMNS) :]):
        return None
    return texts[: -len(COLUMNS)], [float(t) for t in texts[-len(COLUMNS) :]]


def _section_for(text: str, previous: str | None) -> str | None:
    for heading, key in SECTIONS:
        if text.startswith(heading):
            # In the per-serve half, breakfast subs are headed "Breakfast" then "Subway 6-Inch® Subs".
            if key == "subs" and previous == "breakfast":
                return "breakfast-subs"
            return key
    return None


def _paren_depth(text: str) -> int:
    return text.count("(") - text.count(")")


def read_rows(pdf_path: Path) -> tuple[list[Row], str | None]:
    """Every row in the guide, and the month it says it's current for (e.g. "May 2026")."""
    rows: list[Row] = []
    current: Row | None = None
    section: str | None = None
    basis: Basis = "per_serving"
    depth = 0
    effective: str | None = None

    for line in read_lines(pdf_path):
        text = line.text.strip()
        if not text:
            continue
        if effective is None and (match := _EFFECTIVE.search(text)):
            effective = f"{match[1]} {match[2]}"
        if text.startswith("AVG QTY Per"):
            basis = "per_100g" if "100" in text else "per_serving"
            continue
        split = _trailing_numbers(line)
        label = " ".join(split[0]).strip() if split else text

        # Headings first: some carry a note on the same line ("Breakfast  Double values…").
        heading = _section_for(label, section) if depth == 0 and split is None else None
        if heading is not None:
            section = heading
            current = None
            continue
        if (
            text == "values"
            or _EFFECTIVE.fullmatch(text)
            or any(phrase in text for phrase in BOILERPLATE)
        ):
            continue
        if section is None:
            continue

        if label and depth == 0 and not label.startswith("("):
            # A new row's name (possibly with its values on the same line).
            current = Row(section=section, name=label, basis=basis, page=line.page)
            rows.append(current)
        elif label and current is not None:
            current.description = f"{current.description} {label}".strip()
            depth += _paren_depth(label)
            depth = max(depth, 0)
        if split is not None and current is not None:
            current.values = dict(zip(COLUMNS, split[1], strict=True))

    return [row for row in rows if row.values], effective


def recipe_items(description: str) -> list[str]:
    """ "(chicken strips, cheddar, ... mayonnaise on wheat bread)" -> its parts, lower case."""
    text = description.strip().strip("()").strip().rstrip(")").strip()
    return [part.strip().lower() for part in re.split(r",\s*", text) if part.strip()]
