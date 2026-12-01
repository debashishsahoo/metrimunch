"""What an adapter for a menu nutrition document provides."""

from __future__ import annotations

import hashlib
from dataclasses import dataclass
from datetime import date
from pathlib import Path
from typing import Protocol

from metrimunch_ingest.models import MenuDocument
from metrimunch_ingest.sources import SourceDefinition
from metrimunch_ingest.validate.nutrition_rules import Issue


@dataclass(frozen=True)
class MenuReadResult:
    document: MenuDocument
    # Problems found while mapping the layout (as opposed to problems with values).
    issues: list[Issue]


class MenuAdapter(Protocol):
    source: SourceDefinition

    def effective_date(self, pdf_path: Path) -> date | None:
        """The date the document says it is current at, or None if it isn't a usable document."""
        ...

    def read(self, pdf_path: Path, url: str | None) -> MenuReadResult: ...


class NotThisSourceError(Exception):
    """The file isn't a document this adapter understands (wrong chain, country or layout)."""


def sha256_of(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as file:
        for chunk in iter(lambda: file.read(1 << 16), b""):
            digest.update(chunk)
    return digest.hexdigest()
