"""Reads the filling tables in Zambrero's nutritional information PDF.

Each table is transposed compared with most guides: nutrients run down the
left, and each filling has two columns, "per 100g" and "per serve":

    CLASSIC BURRITO (without sauce)
    Choice of Filling:   Barbacoa Beef      Grilled Chicken    ...
                         per 100g per serve per 100g per serve ...
                         677kJ    3360kJ    ...
    Energy               (162kcal) (805kcal) ...
    Protein              7.5g      37.2g     ...
    ...
    Sodium               371mg     1846mg    ...

Values are matched to columns by horizontal position, not by order, because
the PDF sometimes places an energy value on the line above or below the
others in its column. Filling names are matched to column pairs the same way,
which keeps multi-word names like "Classic Beef Mince" together.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from pathlib import Path

from metrimunch_ingest.extract.pdf_lines import Line, Word, read_lines

_VALUE = re.compile(r"^\(?(?P<number>\d+(?:\.\d+)?)(?P<unit>kJ|kcal|g|mg)\)?$")
_ROW_LABELS = {
    "Energy": "energy",
    "Protein": "protein_g",
    "Fat,": "fat_total_g",
    "saturated": "fat_saturated_g",
    "Carbohydrate": "carbohydrate_g",
    "sugar": "sugars_g",
    "Sodium": "sodium_mg",
}
# Words that mean "one serving" in a column header ("per serve", or "per taco" for tacos).
_SERVING_WORDS = {"serve", "taco"}
_EXPECTED_UNIT = {
    "protein_g": "g",
    "fat_total_g": "g",
    "fat_saturated_g": "g",
    "carbohydrate_g": "g",
    "sugars_g": "g",
    "sodium_mg": "mg",
}
_EFFECTIVE_DATE = re.compile(r"correct as of (\d{1,2} [A-Z][a-z]+ \d{4})")
# Zambrero's fillings. Matching against these first keeps adjacent names like
# "Pulled Mushroom" and "Vegetarian" apart even when they're printed close together.
KNOWN_FILLINGS = (
    "Barbacoa Beef",
    "Grilled Chicken",
    "Pork",
    "Lamb",
    "Classic Beef Mince",
    "Pulled Mushroom",
    "Vegetarian",
    "Cheese",
    "Fire-Roasted Capsicum",
)
_CORE_VALUES = {
    "energy_kj",
    "energy_kcal",
    "protein_g",
    "fat_total_g",
    "fat_saturated_g",
    "carbohydrate_g",
    "sugars_g",
    "sodium_mg",
}


@dataclass(frozen=True)
class Column:
    filling: str
    basis: str  # "per_100g" or "per_serving"
    x: float


@dataclass
class FillingTable:
    title: str
    page: int
    columns: list[Column]
    # values[column index][nutrient] -> (value, raw text)
    values: list[dict[str, tuple[float, str]]] = field(default_factory=list)
    problems: list[str] = field(default_factory=list)


def effective_date_text(lines: list[Line]) -> str | None:
    """The "Nutrition data correct as of <date>" statement."""
    for line in lines:
        match = _EFFECTIVE_DATE.search(line.text)
        if match:
            return match.group(1)
    return None


def read_filling_tables(pdf_path: Path) -> tuple[list[FillingTable], list[str], str | None]:
    """Returns the regular filling tables, the titles of sections that aren't, and the effective date."""
    lines = read_lines(pdf_path)
    tables: list[FillingTable] = []
    skipped: list[str] = []

    for index, line in enumerate(lines):
        if not line.text.startswith("Choice of Filling:") or index == 0:
            continue
        title = lines[index - 1].text
        table = _read_table(title, lines, index)
        if table is None:
            skipped.append(f"p{line.page} · {title}")
        else:
            tables.append(table)
    return tables, skipped, effective_date_text(lines)


def _read_table(title: str, lines: list[Line], filling_index: int) -> FillingTable | None:
    filling_line = lines[filling_index]
    header = lines[filling_index + 1] if filling_index + 1 < len(lines) else None
    if header is None or not header.text.startswith("per 100g"):
        return None  # Irregular layout (multi-line headings, extra columns); reviewed by hand.

    pair_centres = _column_pairs(header)
    if not pair_centres:
        return None
    names = _known_names(filling_line.text.removeprefix("Choice of Filling:"))
    if len(names) != len(pair_centres):
        names = _names_by_position(
            filling_line.words[3:], [centre for centre, _, _ in pair_centres]
        )
    if len(names) != len(pair_centres):
        return None

    columns: list[Column] = []
    for name, (_, per_100_x, per_serve_x) in zip(names, pair_centres, strict=True):
        columns.append(Column(name, "per_100g", per_100_x))
        columns.append(Column(name, "per_serving", per_serve_x))

    table = FillingTable(
        title=title, page=filling_line.page, columns=columns, values=[{} for _ in columns]
    )
    current_label = "energy"
    for line in lines[filling_index + 2 :]:
        first = line.words[0].text
        if first in _ROW_LABELS:
            current_label = _ROW_LABELS[first]
        elif not _VALUE.match(first):
            break  # The table has ended.
        for word in line.words:
            _place_value(table, current_label, word)
        if current_label == "sodium_mg":
            break
    if any(not values for values in table.values):
        return None  # A column with nothing in it means the layout wasn't what we expect.
    return table


def _column_pairs(header: Line) -> list[tuple[float, float, float]]:
    """(pair centre, per-100g x, per-serve x) for each "per 100g / per serve" pair."""
    words = header.words
    starts: list[tuple[str, float]] = []
    for i in range(len(words) - 1):
        following = words[i + 1].text
        if words[i].text == "per" and (following == "100g" or following in _SERVING_WORDS):
            centre = (words[i].x0 + words[i + 1].x1) / 2
            starts.append(("100g" if following == "100g" else "serve", centre))
    pairs = []
    for i in range(0, len(starts) - 1, 2):
        (kind_a, x_a), (kind_b, x_b) = starts[i], starts[i + 1]
        if (kind_a, kind_b) != ("100g", "serve"):
            return []
        pairs.append(((x_a + x_b) / 2, x_a, x_b))
    return pairs


def _known_names(text: str) -> list[str]:
    """Splits "Barbacoa Beef Grilled Chicken Pork ..." into known filling names, in order."""
    names: list[str] = []
    rest = text.strip()
    while rest:
        match = next((name for name in KNOWN_FILLINGS if rest.startswith(name)), None)
        if match is None:
            return []
        names.append(match)
        rest = rest[len(match) :].strip()
    return names


def _names_by_position(words: tuple[Word, ...], centres: list[float]) -> list[str]:
    groups: list[list[str]] = [[] for _ in centres]
    for word in words:
        middle = (word.x0 + word.x1) / 2
        nearest = min(range(len(centres)), key=lambda i: abs(centres[i] - middle))
        groups[nearest].append(word.text)
    return [" ".join(group) for group in groups if group]


def _place_value(table: FillingTable, label: str, word: Word) -> None:
    match = _VALUE.match(word.text)
    if match is None:
        return
    number, unit = float(match.group("number")), match.group("unit")
    middle = (word.x0 + word.x1) / 2
    column = min(range(len(table.columns)), key=lambda i: abs(table.columns[i].x - middle))

    if unit in {"kJ", "kcal"}:
        key = "energy_kj" if unit == "kJ" else "energy_kcal"
    else:
        key = label
        if _EXPECTED_UNIT.get(label) != unit:
            table.problems.append(
                f"{table.columns[column].filling}: {label} printed as '{word.text}'"
            )
            return
    if key in table.values[column]:
        table.problems.append(f"{table.columns[column].filling}: two values for {key}")
        return
    table.values[column][key] = (number, word.text)
