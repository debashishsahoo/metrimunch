"""Choosing which document to ingest when there are several.

Chains publish a new guide every few months and older copies stay online,
along with versions for other countries. The rule: use the newest Australian
document, judged by the date printed in the document itself (not the file
name or download date), and never let an older document replace a newer one.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date
from pathlib import Path
from typing import Protocol

from metrimunch_ingest.adapters.base import sha256_of


class DatedDocumentReader(Protocol):
    def effective_date(self, pdf_path: Path) -> date | None: ...


class NoUsableDocumentError(Exception):
    pass


@dataclass(frozen=True)
class Candidate:
    path: Path
    effective_date: date | None
    sha256: str


@dataclass(frozen=True)
class Selection:
    chosen: Candidate
    others: list[Candidate]
    warnings: list[str]


def select_latest(reader: DatedDocumentReader, paths: list[Path]) -> Selection:
    candidates = [Candidate(path, reader.effective_date(path), sha256_of(path)) for path in paths]
    dated = [candidate for candidate in candidates if candidate.effective_date is not None]
    if not dated:
        raise NoUsableDocumentError(
            "None of the files has a recognisable effective date for this source."
        )

    dated.sort(key=lambda candidate: candidate.effective_date or date.min, reverse=True)
    chosen = dated[0]
    warnings = [
        f"{c.path.name}: no effective date found; ignored."
        for c in candidates
        if c.effective_date is None
    ]
    for other in dated[1:]:
        if other.effective_date == chosen.effective_date and other.sha256 != chosen.sha256:
            warnings.append(
                f"{other.path.name} has the same date as {chosen.path.name} but different "
                "contents; check which is correct."
            )
    return Selection(
        chosen=chosen, others=[c for c in candidates if c is not chosen], warnings=warnings
    )
