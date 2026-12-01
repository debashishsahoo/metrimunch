"""Zambrero: reads a locally downloaded Nutritional Information PDF."""

from __future__ import annotations

import re
from collections import defaultdict
from datetime import date, datetime
from pathlib import Path

from metrimunch_ingest.adapters.base import MenuReadResult, NotThisSourceError, sha256_of
from metrimunch_ingest.adapters.zambrero.changes import ZambreroChanges
from metrimunch_ingest.adapters.zambrero.sauces import read_sauces
from metrimunch_ingest.adapters.zambrero.tables import (
    FillingTable,
    effective_date_text,
    read_filling_tables,
)
from metrimunch_ingest.extract.pdf_lines import read_lines
from metrimunch_ingest.models import (
    Component,
    Configuration,
    DocumentInfo,
    MenuDocument,
    MenuItem,
    Nutrients,
    NutritionFact,
    Option,
    OptionGroup,
    Variant,
)
from metrimunch_ingest.slugs import slugify
from metrimunch_ingest.sources import ZAMBRERO_NUTRITION, SourceDefinition
from metrimunch_ingest.validate.nutrition_rules import Issue

# Title (without size words or notes) -> item slug, name, category.
ITEMS: dict[str, tuple[str, str, tuple[str, str]]] = {
    "CLASSIC BURRITO": ("classic-burrito", "Classic Burrito", ("burritos", "Burritos")),
    "CLASSIC BOWL": ("classic-bowl", "Classic Bowl", ("bowls", "Bowls")),
    "TOASTED BURRITO": ("toasted-burrito", "Toasted Burrito", ("burritos", "Burritos")),
    "SIGNATURE BURRITO": ("signature-burrito", "Signature Burrito", ("burritos", "Burritos")),
    "SIGNATURE BOWL": ("signature-bowl", "Signature Bowl", ("bowls", "Bowls")),
    "CALI BURRITO": ("cali-burrito", "Cali Burrito", ("burritos", "Burritos")),
    "NACHOS": ("nachos", "Nachos", ("nachos", "Nachos")),
    "QUESADILLA": ("quesadilla", "Quesadilla", ("quesadillas", "Quesadillas")),
    "SOFT TACO": ("soft-taco", "Soft Taco", ("tacos", "Tacos")),
    "DOS CAPAS": ("dos-capas", "Dos Capas", ("tacos", "Tacos")),
    "FAT TACO": ("fat-taco", "Fat Taco", ("tacos", "Tacos")),
    "KIDS QUESADILLA": ("kids-quesadilla", "Kids Quesadilla", ("kids", "Kids")),
    "KIDS NACHOS": ("kids-nachos", "Kids Nachos", ("kids", "Kids")),
    "KIDS BURRITO": ("kids-burrito", "Kids Burrito", ("kids", "Kids")),
    "KIDS BOWL": ("kids-bowl", "Kids Bowl", ("kids", "Kids")),
}
SIZE_WORDS = {"SMALL": "Small", "BIG": "Big"}
SIZE_ORDER = ("Small", "Regular", "Big", "Standard", "With corn chips", "With chips")
DEFAULT_FILLING = "grilled-chicken"
_KIDS_SIDE = re.compile(r"\s+with\s+(?P<side>Corn Chips|Chips)$", re.IGNORECASE)
_NUTRIENTS = (
    "energy_kj",
    "energy_kcal",
    "protein_g",
    "fat_total_g",
    "fat_saturated_g",
    "carbohydrate_g",
    "sugars_g",
    "sodium_mg",
)


class ZambreroNutritionAdapter:
    source: SourceDefinition = ZAMBRERO_NUTRITION

    def effective_date(self, pdf_path: Path) -> date | None:
        return _parse_date(effective_date_text(read_lines(pdf_path, range(1, 3))))

    def read(self, pdf_path: Path, url: str | None) -> MenuReadResult:
        tables, skipped, effective_text = read_filling_tables(pdf_path)
        if not tables:
            raise NotThisSourceError(f"{pdf_path.name} has no Zambrero filling tables.")
        issues = [
            Issue(
                "unmapped_section", "warning", "Irregular table layout; not imported.", {"at": at}
            )
            for at in skipped
        ]

        grouped: dict[str, list[tuple[str, FillingTable]]] = defaultdict(list)
        excludes_sauce: set[str] = set()
        for table in tables:
            parsed = _parse_title(table.title)
            if parsed is None:
                issues.append(
                    Issue(
                        "unmapped_section",
                        "warning",
                        "Unknown section; not imported.",
                        {"at": f"p{table.page} · {table.title}"},
                    )
                )
                continue
            base, size = parsed
            grouped[base].append((size, table))
            if "without sauce" in table.title.lower():
                excludes_sauce.add(base)

        components: dict[str, Component] = {}
        changes = ZambreroChanges(read_sauces(pdf_path))
        items = [
            _build_item(base, entries, base in excludes_sauce, components, changes)
            for base, entries in grouped.items()
        ]
        for slug, component in changes.components.items():
            components.setdefault(slug, component)

        effective = _parse_date(effective_text)
        if effective is None:
            issues.append(
                Issue("no_effective_date", "warning", "Couldn't find the 'correct as of' date.")
            )
        assert self.source.vendor is not None
        document = MenuDocument(
            vendor_slug=self.source.vendor.slug,
            vendor_name=self.source.vendor.name,
            document=DocumentInfo(
                url=url,
                title=f"Zambrero Nutritional Information, correct as of {effective:%-d %B %Y}"
                if effective
                else "Zambrero Nutritional Information",
                effective_date=effective,
                sha256=sha256_of(pdf_path),
                page_count=max((table.page for table in tables), default=None),
            ),
            components=tuple(sorted(components.values(), key=lambda c: c.slug)),
            items=tuple(items),
        )
        return MenuReadResult(document=document, issues=issues)


def _parse_title(title: str) -> tuple[str, str] | None:
    """ "CLASSIC SMALL BURRITO (without sauce)" -> ("CLASSIC BURRITO", "Small")."""
    text = re.sub(r"\(without sauce\)|\*", "", title).strip()
    kids_side = _KIDS_SIDE.search(text)
    size = "Regular"
    if kids_side:
        text = text[: kids_side.start()].strip()
        size = (
            "With corn chips" if kids_side.group("side").lower() == "corn chips" else "With chips"
        )
    elif text.upper().startswith("KIDS"):
        size = "Standard"
    words = text.upper().split()
    for word, label in SIZE_WORDS.items():
        if word in words:
            words.remove(word)
            size = label
    base = " ".join(words)
    return (base, size) if base in ITEMS else None


def _build_item(
    base: str,
    entries: list[tuple[str, FillingTable]],
    excludes_sauce: bool,
    components: dict[str, Component],
    changes: ZambreroChanges,
) -> MenuItem:
    slug, name, category = ITEMS[base]
    entries.sort(key=lambda entry: SIZE_ORDER.index(entry[0]))
    sizes = [size for size, _ in entries]
    default_size = next(
        (s for s in ("Regular", "Standard", "With corn chips") if s in sizes), sizes[0]
    )
    return MenuItem(
        slug=slug,
        name=name,
        category_slug=category[0],
        category_name=category[1],
        description="Nutrition figures exclude sauce." if excludes_sauce else None,
        variants=tuple(
            _with_changes(
                _build_variant(name, size, table, size == default_size, components),
                changes.groups(slug, size, excludes_sauce),
            )
            for size, table in entries
        ),
    )


def _with_changes(variant: Variant, groups: list[OptionGroup]) -> Variant:
    return variant.model_copy(update={"groups": (*variant.groups, *groups)})


def _build_variant(
    item_name: str,
    size: str,
    table: FillingTable,
    is_default: bool,
    components: dict[str, Component],
) -> Variant:
    fillings = list(dict.fromkeys(column.filling for column in table.columns))
    default = (
        DEFAULT_FILLING
        if DEFAULT_FILLING in {slugify(f) for f in fillings}
        else slugify(fillings[0])
    )

    options = []
    for filling in fillings:
        component_slug = slugify(filling)
        components.setdefault(
            component_slug,
            Component(
                slug=component_slug,
                name=filling,
                component_class="cheese"
                if filling == "Cheese"
                else "vegetable"
                if filling in {"Vegetarian", "Fire-Roasted Capsicum"}
                else "protein",
            ),
        )
        options.append(
            Option(
                slug=component_slug,
                label=filling,
                action="select",
                is_default=component_slug == default,
                component_slug=component_slug,
            )
        )

    configurations = []
    for filling in fillings:
        facts = tuple(
            _fact(table, index)
            for index, column in enumerate(table.columns)
            if column.filling == filling
        )
        configurations.append(
            Configuration(
                label=f"{size} {item_name}, {filling}",
                option_slugs=(slugify(filling),),
                is_standard=slugify(filling) == default,
                facts=facts,
            )
        )

    return Variant(
        slug=slugify(size),
        size_label=size,
        is_default=is_default,
        groups=(
            OptionGroup(
                slug="filling", name="Filling", min_select=1, max_select=1, options=tuple(options)
            ),
        ),
        configurations=tuple(configurations),
    )


def _fact(table: FillingTable, column_index: int) -> NutritionFact:
    column = table.columns[column_index]
    values = table.values[column_index]
    nutrients = Nutrients(**{name: values[name][0] for name in _NUTRIENTS if name in values})
    return NutritionFact(
        basis="per_100g" if column.basis == "per_100g" else "per_serving",
        nutrients=nutrients,
        source_locator=f"p{table.page} · {table.title} · {column.filling} · "
        f"{'per 100g' if column.basis == 'per_100g' else 'per serve'}",
        source_values={name: raw for name, (_, raw) in values.items()},
    )


def _parse_date(text: str | None) -> date | None:
    if text is None:
        return None
    try:
        return datetime.strptime(text, "%d %B %Y").date()
    except ValueError:
        return None
