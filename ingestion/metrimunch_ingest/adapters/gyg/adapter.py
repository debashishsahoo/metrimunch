"""Guzman y Gomez: reads a locally downloaded Allergen and Nutritional Guide."""

from __future__ import annotations

from datetime import date, datetime
from pathlib import Path

from metrimunch_ingest.adapters.base import MenuReadResult, NotThisSourceError, sha256_of
from metrimunch_ingest.adapters.gyg.mapping import map_rows
from metrimunch_ingest.adapters.gyg.tables import effective_date_text, parse_lines
from metrimunch_ingest.extract.pdf_lines import read_lines
from metrimunch_ingest.models import DocumentInfo, MenuDocument
from metrimunch_ingest.sources import GYG_NUTRITION, SourceDefinition
from metrimunch_ingest.validate.nutrition_rules import Issue


class GygNutritionAdapter:
    source: SourceDefinition = GYG_NUTRITION

    def effective_date(self, pdf_path: Path) -> date | None:
        return _parse_date(effective_date_text(read_lines(pdf_path, range(1, 6))))

    def read(self, pdf_path: Path, url: str | None) -> MenuReadResult:
        lines = read_lines(pdf_path)
        rows = parse_lines(lines)
        if not rows:
            # Other countries' guides have no kJ column, so no row has all ten values.
            raise NotThisSourceError(f"{pdf_path.name} has no Australian GYG nutrition tables.")
        mapped = map_rows(rows)
        issues = list(mapped.issues)

        effective = _parse_date(effective_date_text(lines))
        if effective is None:
            issues.append(
                Issue(
                    "no_effective_date",
                    "warning",
                    "Couldn't find the 'current at' date in the document footer.",
                )
            )

        assert self.source.vendor is not None
        document = MenuDocument(
            vendor_slug=self.source.vendor.slug,
            vendor_name=self.source.vendor.name,
            document=DocumentInfo(
                url=url,
                title=f"GYG Allergen and Nutritional Guide, current at {effective:%-d %B %Y}"
                if effective
                else "GYG Allergen and Nutritional Guide",
                effective_date=effective,
                sha256=sha256_of(pdf_path),
                page_count=max((line.page for line in lines), default=None),
            ),
            components=tuple(mapped.components),
            items=tuple(mapped.items),
        )
        return MenuReadResult(document=document, issues=issues)


def _parse_date(text: str | None) -> date | None:
    if text is None:
        return None
    try:
        return datetime.strptime(text, "%B %d, %Y").date()
    except ValueError:
        return None
