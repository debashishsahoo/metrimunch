"""Reads a PDF page as lines of positioned words.

Nutrition guides are laid out as visual tables. Plain text extraction loses
the column positions and inserts stray spaces inside words, so instead we
take each word with its coordinates, group words that share a baseline into
lines, and let the caller decide which part of a line is a label and which
part holds numbers.
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import pdfplumber

# Words whose tops are within this many points share a line.
LINE_TOLERANCE = 3.0

_NUMBER = re.compile(r"^[+\-−]?\d+(?:\.\d+)?$")
_SIGN = {"+", "-", "−"}


@dataclass(frozen=True)
class Word:
    text: str
    x0: float
    x1: float
    top: float


@dataclass(frozen=True)
class Line:
    page: int
    top: float
    words: tuple[Word, ...]

    @property
    def text(self) -> str:
        return " ".join(word.text for word in self.words)

    def words_left_of(self, x: float) -> tuple[Word, ...]:
        return tuple(word for word in self.words if word.x1 <= x)

    def words_right_of(self, x: float) -> tuple[Word, ...]:
        return tuple(word for word in self.words if word.x0 >= x)


def read_lines(pdf_path: Path, pages: range | None = None) -> list[Line]:
    """Every line of every requested page (1-based page numbers), top to bottom."""
    lines: list[Line] = []
    with pdfplumber.open(pdf_path) as pdf:
        page_numbers = pages or range(1, len(pdf.pages) + 1)
        for number in page_numbers:
            words = pdf.pages[number - 1].extract_words(keep_blank_chars=False)
            lines.extend(group_into_lines(number, words))
    return lines


def group_into_lines(page: int, raw_words: list[dict[str, Any]]) -> list[Line]:
    """Groups pdfplumber word dicts into lines ordered top to bottom, words left to right."""
    words = sorted(
        (Word(str(w["text"]), float(w["x0"]), float(w["x1"]), float(w["top"])) for w in raw_words),
        key=lambda word: (word.top, word.x0),
    )
    lines: list[list[Word]] = []
    for word in words:
        if lines and abs(lines[-1][0].top - word.top) <= LINE_TOLERANCE:
            lines[-1].append(word)
        else:
            lines.append([word])
    return [
        Line(page=page, top=group[0].top, words=tuple(sorted(group, key=lambda w: w.x0)))
        for group in lines
    ]


def is_number(text: str) -> bool:
    return bool(_NUMBER.match(text))


def parse_numbers(words: tuple[Word, ...]) -> list[float] | None:
    """Reads a run of numeric words, joining a detached sign ("+ 15") to its number.

    Returns None if any word is not part of a number, so callers can tell a
    data row from a heading or a footnote.
    """
    values: list[float] = []
    pending_sign = ""
    for word in words:
        text = word.text.replace(",", "")
        if text in _SIGN:
            if pending_sign:
                return None
            pending_sign = text
            continue
        if not is_number(text):
            return None
        sign = pending_sign or ""
        pending_sign = ""
        values.append(float((sign + text).replace("−", "-").replace("+", "")))
    if pending_sign:
        return None
    return values
