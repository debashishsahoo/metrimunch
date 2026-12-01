"""Reads the nutrition tables in Guzman y Gomez's Allergen and Nutritional Guide.

Each table has an upper-case heading (sometimes over two lines), a header
row of column names, then rows of a label followed by ten numbers:

    serve (g), energy (kJ), energy (Cal), protein, total fat, saturated fat,
    carbohydrate, sugars, fibre, sodium (mg)

Some rows are changes rather than items ("For spicy add + 15 + 70 ...",
"Swap White Rice for Brown Rice 0 - 60 ..."); their numbers carry signs.
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from pathlib import Path

from metrimunch_ingest.extract.pdf_lines import Line, is_number, parse_numbers, read_lines

COLUMNS = (
    "serve_g",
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

_HEADER_WORDS = {
    "SERVE",
    "SIZE",
    "ENERGY",
    "PROTEIN",
    "TOTAL",
    "FAT",
    "SATURATED",
    "CARBOHYDRATE",
    "SUGARS",
    "FIBRE",
    "SODIUM",
    "(g)",
    "(kJ)",
    "(Cal)",
    "(mg)",
}
_IGNORED_HEADINGS = {"NUTRITIONAL INFORMATION", "NUTRITIONAL", "INFORMATION"}
_EFFECTIVE_DATE = re.compile(r"current at ([A-Z][a-z]+ \d{1,2}, \d{4})")


@dataclass(frozen=True)
class TableRow:
    section: str
    label: str
    values: dict[str, float]
    raw: tuple[str, ...]
    page: int
    is_change: bool

    @property
    def locator(self) -> str:
        return f"p{self.page} · {self.section} · {self.label}"


def read_tables(pdf_path: Path) -> list[TableRow]:
    return parse_lines(read_lines(pdf_path))


def parse_lines(lines: list[Line]) -> list[TableRow]:
    rows: list[TableRow] = []
    heading_parts: list[str] = []
    section = ""
    last_was_row = False
    page = 0

    for line in lines:
        if line.page != page:
            # Headings never carry over a page break; a continued table repeats its heading.
            page = line.page
            heading_parts = []
            last_was_row = False

        label_words, value_words = _split_label_and_values(line)
        values = parse_numbers(value_words) if value_words else None

        if values is not None and len(values) == len(COLUMNS) and label_words:
            if heading_parts:
                section = _normalise_heading(" ".join(heading_parts))
                heading_parts = []
            label = " ".join(word.text for word in label_words)
            raw = tuple(word.text for word in value_words)
            rows.append(
                TableRow(
                    section=section,
                    label=label,
                    values=dict(zip(COLUMNS, values, strict=True)),
                    raw=raw,
                    page=line.page,
                    is_change=any(text in {"+", "-", "−"} or text[0] in "+-−" for text in raw),
                )
            )
            last_was_row = True
            continue

        heading = _heading_text(line)
        if heading:
            if last_was_row:
                heading_parts = []
            heading_parts.append(heading)
            last_was_row = False

    return rows


def effective_date_text(lines: list[Line]) -> str | None:
    """The "current at <date>" statement printed in every page footer."""
    for line in lines:
        match = _EFFECTIVE_DATE.search(line.text)
        if match:
            return match.group(1)
    return None


def _split_label_and_values(line: Line) -> tuple[tuple, tuple]:  # type: ignore[type-arg]
    """Splits trailing numbers (and their detached signs) from the leading label."""
    words = line.words
    split = len(words)
    while split > 0 and (
        is_number(words[split - 1].text.replace(",", ""))
        or words[split - 1].text in {"+", "-", "−"}
    ):
        split -= 1
    return words[:split], words[split:]


def _heading_text(line: Line) -> str:
    """Upper-case words before any column headers, e.g. "EXTRAS - REG BURRITOS, BOWLS"."""
    parts: list[str] = []
    for word in line.words:
        if word.text in _HEADER_WORDS:
            break
        parts.append(word.text)
    text = " ".join(parts).strip()
    if not text or text in _IGNORED_HEADINGS or text.endswith("NUTRITIONAL INFORMATION"):
        return ""
    letters = [c for c in text if c.isalpha()]
    if not letters or any(c.islower() for c in letters):
        return ""
    return text


def _normalise_heading(text: str) -> str:
    text = re.sub(r"\((?:CONTINUED|CONT\.?)\)", "", text.replace("’", "'"))
    return re.sub(r"\s+", " ", text).strip()
