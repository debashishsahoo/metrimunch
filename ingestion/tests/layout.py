"""Builds synthetic PDF lines for parser tests.

Real source documents are never committed, so tests describe a page as rows
of (x position, text) pairs that imitate each guide's layout.
"""

from __future__ import annotations

from metrimunch_ingest.extract.pdf_lines import Line, Word


def line(page: int, top: float, *cells: tuple[float, str]) -> Line:
    """One line of words. Each cell is (x0, text); multi-word text is split with even spacing."""
    words: list[Word] = []
    for x0, text in cells:
        x = x0
        for token in text.split():
            width = 6.0 * len(token)
            words.append(Word(token, x, x + width, top))
            x += width + 4
    return Line(page=page, top=top, words=tuple(words))


def numbers_at(start: float, step: float, values: list[str]) -> list[tuple[float, str]]:
    """Cells for a row of values laid out in evenly spaced columns."""
    return [(start + index * step, value) for index, value in enumerate(values)]
