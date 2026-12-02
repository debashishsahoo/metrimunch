"""Grill'd: menu items, nutrition and prices from its ordering app.

Grill'd publishes nutrition only in its ordering app, per item and per bun:
choosing a bun shows the whole burger's nutrition with that bun. So each bun
is a published build (official), and the app's extras, additions and removals
are offered as changes with their price; Grill'd gives no figures for single
ingredients, so those changes carry no nutrition and the calculator says so.

Grill'd prints kJ but not Calories; kcal is calculated (÷ 4.184) and stored as
derived.
"""

from __future__ import annotations

import json
import re
from dataclasses import dataclass, field
from datetime import date
from pathlib import Path
from zoneinfo import ZoneInfo

from pydantic import ValidationError

from metrimunch_ingest.adapters.base import MenuReadResult, NotThisSourceError, sha256_of
from metrimunch_ingest.adapters.grilld.snapshot import (
    GrilldSnapshot,
    Item,
    nutrients,
    table_values,
)
from metrimunch_ingest.adapters.grilld.snapshot import Option as AppOption
from metrimunch_ingest.models import (
    Component,
    Configuration,
    DocumentInfo,
    MenuDocument,
    MenuItem,
    NutritionFact,
    Option,
    OptionGroup,
    Variant,
)
from metrimunch_ingest.ordering import Mapping, PricedSubject
from metrimunch_ingest.slugs import slugify
from metrimunch_ingest.sources import GRILLD_ORDERING, SourceDefinition
from metrimunch_ingest.validate.nutrition_rules import Issue

MELBOURNE = ZoneInfo("Australia/Melbourne")
# "Famous Grill'd Chips - Large" -> the item "Famous Grill'd Chips" in size "Large".
_SIZED = re.compile(r"^(?P<name>.+?) - (?P<size>Regular|Large|Small|Mini)$", re.IGNORECASE)


def _facts(table: list[list[str]], locator: str) -> tuple[NutritionFact, ...]:
    facts = []
    for column, basis in ((1, "per_serving"), (3, "per_100g")):
        values = table_values(table, column)
        if values is None:
            continue
        facts.append(
            NutritionFact(
                basis=basis,  # type: ignore[arg-type]
                nutrients=nutrients(values),
                source_locator=f"{locator}, {'per serve' if column == 1 else 'per 100 g'}",
                source_values={row[0]: row[column] for row in table[1:] if len(row) > column},
                energy_kcal_is_derived=True,
            )
        )
    return tuple(facts)


@dataclass
class Built:
    items: dict[str, MenuItem] = field(default_factory=dict)
    components: dict[str, Component] = field(default_factory=dict)
    issues: list[Issue] = field(default_factory=list)
    prices: Mapping = field(default_factory=Mapping)


class _Builder:
    def __init__(self, snapshot: GrilldSnapshot) -> None:
        self.snapshot = snapshot
        self.built = Built()

    def _component(self, title: str) -> str:
        name = re.sub(r"^no ", "", title, flags=re.IGNORECASE).strip()
        slug = slugify(name)
        self.built.components.setdefault(
            slug, Component(slug=slug, name=name, component_class="other")
        )
        return slug

    def _changes(self, path: str, options: list[AppOption], action: str) -> list[Option]:
        made = []
        seen: set[str] = set()
        for app_option in options:
            prefix = "no" if action == "remove" else "add"
            slug = f"{prefix}-{slugify(re.sub(r'^no ', '', app_option.title, flags=re.IGNORECASE))}"
            if slug in seen:
                continue
            seen.add(slug)
            made.append(
                Option(
                    slug=slug,
                    label=app_option.title,
                    action=action,  # type: ignore[arg-type]
                    component_slug=self._component(app_option.title),
                )
            )
            cents = 0 if action == "remove" else app_option.price_in_cents
            if cents is not None:
                self.built.prices.prices.append(
                    PricedSubject(
                        "modifier_option",
                        f"{path}/{'leave-out' if action == 'remove' else 'add'}/{slug}",
                        cents,
                        app_option.title,
                    )
                )
        return made

    def variant(self, item: Item, item_slug: str, size: str) -> Variant | None:
        path = f"{item_slug}/{slugify(size)}"
        locator = f"Grill'd ordering, {self.snapshot.store}: {item.title}"
        detail = item.detail
        groups: list[OptionGroup] = []
        configurations: list[Configuration] = []

        # A choice whose every option has its own nutrition (the bun) is a set of published builds.
        anchor = next(
            (
                c
                for c in (detail.choices if detail else [])
                if c.items and all(o.table for o in c.items)
            ),
            None,
        )
        if anchor is not None:
            default = next(
                (o for o in anchor.items if o.kilojoules == item.kilojoules), anchor.items[0]
            )
            options = []
            for app_option in anchor.items:
                slug = slugify(app_option.title)
                options.append(
                    Option(
                        slug=slug,
                        label=app_option.title,
                        action="select",
                        is_default=app_option is default,
                    )
                )
                assert app_option.table is not None
                facts = _facts(app_option.table, f"{locator}, {app_option.title}")
                if facts:
                    configurations.append(
                        Configuration(
                            label=f"{item.title}, {app_option.title}",
                            option_slugs=(slug,),
                            is_standard=app_option is default,
                            facts=facts,
                        )
                    )
                if app_option is not default and app_option.price_in_cents is not None:
                    self.built.prices.prices.append(
                        PricedSubject(
                            "modifier_option",
                            f"{path}/{slugify(anchor.title)}/{slug}",
                            app_option.price_in_cents,
                            app_option.title,
                        )
                    )
            groups.append(
                OptionGroup(
                    slug=slugify(anchor.title),
                    name=anchor.title,
                    min_select=1,
                    max_select=1,
                    options=tuple(options),
                )
            )
        elif item.table:
            facts = _facts(item.table, locator)
            if facts:
                configurations.append(
                    Configuration(label=item.title, option_slugs=(), is_standard=True, facts=facts)
                )

        if not configurations:
            self.built.issues.append(
                Issue(
                    "no_nutrition",
                    "warning",
                    f"{item.title}: Grill'd shows no nutrition; not listed.",
                )
            )
            return None

        if detail is not None:
            add = self._changes(path, [*detail.extras, *detail.additions], "add")
            if add:
                groups.append(
                    OptionGroup(
                        slug="add", name="Add", min_select=0, max_select=None, options=tuple(add)
                    )
                )
            leave_out = self._changes(path, detail.subtractions, "remove")
            if leave_out:
                groups.append(
                    OptionGroup(
                        slug="leave-out",
                        name="Leave out",
                        min_select=0,
                        max_select=None,
                        options=tuple(leave_out),
                    )
                )

        if item.price_in_cents is not None:
            self.built.prices.prices.append(
                PricedSubject("menu_item_variant", path, item.price_in_cents, item.title)
            )
        return Variant(
            slug=slugify(size),
            size_label=size,
            is_default=False,  # Set once all of an item's sizes are known.
            groups=tuple(groups),
            configurations=tuple(configurations),
        )

    def build(self) -> Built:
        for item in self.snapshot.items:
            sized = _SIZED.match(item.title)
            name, size = (
                (sized.group("name"), sized.group("size").title())
                if sized
                else (item.title, "Regular")
            )
            slug = slugify(name)
            variant = self.variant(item, slug, size)
            if variant is None:
                continue
            existing = self.built.items.get(slug)
            if existing is not None and any(v.slug == variant.slug for v in existing.variants):
                continue  # The same item listed in two categories.
            variants = _one_default((*existing.variants, variant) if existing else (variant,))
            self.built.items[slug] = MenuItem(
                slug=slug,
                name=name,
                category_slug=existing.category_slug if existing else slugify(item.category),
                category_name=existing.category_name if existing else item.category,
                description=existing.description if existing else item.description,
                variants=variants,
            )
        return self.built


def _one_default(variants: tuple[Variant, ...]) -> tuple[Variant, ...]:
    """Regular is the default size when there is one; otherwise the first listed."""
    default = next((v for v in variants if v.slug == "regular"), variants[0])
    return tuple(v.model_copy(update={"is_default": v is default}) for v in variants)


def read_snapshot(path: Path) -> GrilldSnapshot | None:
    try:
        snapshot = GrilldSnapshot.model_validate_json(path.read_text(encoding="utf-8"))
    except (ValidationError, UnicodeDecodeError, json.JSONDecodeError):
        return None
    return snapshot if snapshot.chain == "grilld" else None


def build(snapshot: GrilldSnapshot) -> Built:
    return _Builder(snapshot).build()


class GrilldOrderingAdapter:
    source: SourceDefinition = GRILLD_ORDERING

    def effective_date(self, pdf_path: Path) -> date | None:
        snapshot = read_snapshot(pdf_path)
        return snapshot.captured_at.astimezone(MELBOURNE).date() if snapshot else None

    def read(self, pdf_path: Path, url: str | None) -> MenuReadResult:
        snapshot = read_snapshot(pdf_path)
        if snapshot is None:
            raise NotThisSourceError(f"{pdf_path.name} isn't a Grill'd ordering snapshot.")
        built = build(snapshot)
        observed = snapshot.captured_at.astimezone(MELBOURNE).date()
        document = MenuDocument(
            vendor_slug="grilld",
            vendor_name="Grill'd",
            document=DocumentInfo(
                url=url or snapshot.source_url,
                title=f"Grill'd {snapshot.store} ordering menu, {observed.isoformat()}",
                effective_date=observed,
                sha256=sha256_of(pdf_path),
                page_count=None,
            ),
            components=tuple(built.components.values()),
            items=tuple(built.items.values()),
        )
        return MenuReadResult(document=document, issues=built.issues)
