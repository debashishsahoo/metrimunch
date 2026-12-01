"""Turns rows from the GYG guide into menu items, options and official builds."""

from __future__ import annotations

import re
from dataclasses import dataclass, field

from metrimunch_ingest.adapters.gyg.sections import SECTIONS, Extras, FillingItem, SimpleItems
from metrimunch_ingest.adapters.gyg.tables import TableRow
from metrimunch_ingest.models import (
    Component,
    ComponentClass,
    Configuration,
    MenuItem,
    Nutrients,
    NutritionFact,
    Option,
    OptionGroup,
    Variant,
)
from metrimunch_ingest.slugs import slugify
from metrimunch_ingest.validate.nutrition_rules import Issue

_FILLING_ROW = re.compile(r"^mild (?P<filling>.+)$", re.IGNORECASE)
_SPICY_ROW = re.compile(r"^for spicy add$", re.IGNORECASE)
_SWAP_ROW = re.compile(r"^swap (?P<old>.+) for (?P<new>.+)$", re.IGNORECASE)
_SIZE_FIRST = re.compile(r"^(?P<size>Small|Medium|Large) (?P<name>.+)$")
_SIZE_LAST = re.compile(r"^(?P<name>.+) - (?P<size>Large|Medium|Small|Family Fries|Family)$")
_EXTRA_SIZE_SUFFIX = re.compile(r"\s+-\s+(Regular|Mini(\s*/\s*Kids)?)$", re.IGNORECASE)
_EXTRA_SCOPE = re.compile(r"^(?P<name>.+) \((?P<scope>Bowl|Burrito)\)$")
_TAG = re.compile(r"\s*\[[A-Z]+\]$")

DEFAULT_FILLING = "grilled-chicken"
SIZE_ORDER = ("1 taco", "Mini", "Regular", "Small", "Medium", "Large", "Family", "Family Fries")


@dataclass
class _ItemBuilder:
    slug: str
    name: str
    category: tuple[str, str]
    variants: dict[str, _VariantBuilder] = field(default_factory=dict)


@dataclass
class _VariantBuilder:
    size: str
    fillings: list[TableRow] = field(default_factory=list)
    spicy: TableRow | None = None
    swaps: list[TableRow] = field(default_factory=list)
    extras: list[tuple[str, TableRow]] = field(default_factory=list)
    simple: TableRow | None = None


@dataclass
class MappedMenu:
    items: list[MenuItem]
    components: list[Component]
    issues: list[Issue]


def map_rows(rows: list[TableRow]) -> MappedMenu:
    builders: dict[str, _ItemBuilder] = {}
    extras_rows: list[tuple[Extras, TableRow]] = []
    issues: list[Issue] = []

    for row in rows:
        section = SECTIONS.get(row.section)
        if section is None:
            issues.append(
                _unmapped(row, "This section isn't recognised, so its rows were not imported.")
            )
        elif isinstance(section, FillingItem):
            _add_filling_row(builders, section, row, issues)
        elif isinstance(section, SimpleItems):
            _add_simple_row(builders, section, row, issues)
        else:
            extras_rows.append((section, row))

    for extras, row in extras_rows:
        _attach_extra(builders, extras, row, issues)

    for builder in builders.values():
        for size, variant in list(builder.variants.items()):
            if variant.simple is None and not variant.fillings:
                del builder.variants[size]
                issues.append(
                    Issue(
                        "no_fillings",
                        "warning",
                        "Section has no filling rows; size skipped.",
                        {"at": f"{builder.slug}/{size}"},
                    )
                )

    components: dict[str, Component] = {}
    items = [_build_item(b, components) for b in builders.values() if b.variants]
    return MappedMenu(
        items=items, components=sorted(components.values(), key=lambda c: c.slug), issues=issues
    )


# Collecting rows ------------------------------------------------------------------------


def _variant(
    builders: dict[str, _ItemBuilder], slug: str, name: str, category: tuple[str, str], size: str
) -> _VariantBuilder:
    builder = builders.setdefault(slug, _ItemBuilder(slug, name, category))
    return builder.variants.setdefault(size, _VariantBuilder(size))


def _add_filling_row(
    builders: dict[str, _ItemBuilder], section: FillingItem, row: TableRow, issues: list[Issue]
) -> None:
    variant = _variant(builders, section.slug, section.name, section.category, section.size)
    if not row.is_change and _FILLING_ROW.match(row.label):
        variant.fillings.append(row)
    elif row.is_change and _SPICY_ROW.match(row.label):
        variant.spicy = row
    elif row.is_change and _SWAP_ROW.match(row.label):
        variant.swaps.append(row)
    else:
        issues.append(_unmapped(row, "Row doesn't match a filling, spicy or swap pattern."))


def _add_simple_row(
    builders: dict[str, _ItemBuilder], section: SimpleItems, row: TableRow, issues: list[Issue]
) -> None:
    if row.is_change:
        issues.append(_unmapped(row, "Add-on rows in this section aren't modelled yet."))
        return
    name, size = row.label, "Regular"
    for pattern in (_SIZE_FIRST, _SIZE_LAST):
        match = pattern.match(row.label)
        if match:
            name, size = match.group("name"), match.group("size")
            break
    full_name = f"{section.name_prefix}{name}"
    variant = _variant(builders, slugify(full_name), full_name, section.category, size)
    variant.simple = row


def _attach_extra(
    builders: dict[str, _ItemBuilder], extras: Extras, row: TableRow, issues: list[Issue]
) -> None:
    if row.is_change:
        issues.append(_unmapped(row, "Change rows in extras tables aren't modelled yet."))
        return
    name = _EXTRA_SIZE_SUFFIX.sub("", row.label)
    scope = None
    scoped = _EXTRA_SCOPE.match(name)
    if scoped:
        name, scope = scoped.group("name"), scoped.group("scope")
    attached = False
    for slug in extras.item_slugs:
        builder = builders.get(slug)
        if builder is None or extras.size not in builder.variants:
            continue
        if scope == "Bowl" and "bowl" not in slug and "salad" not in slug:
            continue
        if scope == "Burrito" and "burrito" not in slug:
            continue
        builder.variants[extras.size].extras.append((name, row))
        attached = True
    if not attached:
        issues.append(_unmapped(row, "No item at this size takes this extra."))


# Building records -----------------------------------------------------------------------


def _build_item(builder: _ItemBuilder, components: dict[str, Component]) -> MenuItem:
    sizes = sorted(builder.variants, key=_size_rank)
    default_size = (
        "Regular" if "Regular" in sizes else ("Medium" if "Medium" in sizes else sizes[0])
    )
    return MenuItem(
        slug=builder.slug,
        name=builder.name,
        category_slug=builder.category[0],
        category_name=builder.category[1],
        variants=tuple(
            _build_variant(builder, builder.variants[size], size == default_size, components)
            for size in sizes
        ),
    )


def _build_variant(
    item: _ItemBuilder, variant: _VariantBuilder, is_default: bool, components: dict[str, Component]
) -> Variant:
    size_slug = slugify(variant.size)
    if variant.simple is not None:
        return Variant(
            slug=size_slug,
            size_label=variant.size,
            is_default=is_default,
            configurations=(
                Configuration(
                    label=f"{variant.size} {item.name}",
                    option_slugs=(),
                    is_standard=True,
                    facts=(_serving_fact(variant.simple),),
                ),
            ),
        )

    groups: list[OptionGroup] = [_filling_group(variant, components)]
    heat = _heat_group(variant)
    if heat:
        groups.append(heat)
    if variant.swaps:
        groups.append(_swap_group(variant, components))
    if variant.extras:
        groups.append(_extras_group(variant, components))

    default_filling = groups[0].options[[o.is_default for o in groups[0].options].index(True)].slug
    configurations = tuple(
        Configuration(
            label=f"{variant.size} {item.name}, mild, {_filling_name(row)}",
            option_slugs=(slugify(_filling_name(row)), *(("mild",) if heat else ())),
            is_standard=slugify(_filling_name(row)) == default_filling,
            facts=(_serving_fact(row),),
        )
        for row in variant.fillings
    )
    return Variant(
        slug=size_slug,
        size_label=variant.size,
        is_default=is_default,
        groups=tuple(groups),
        configurations=configurations,
    )


def _filling_group(variant: _VariantBuilder, components: dict[str, Component]) -> OptionGroup:
    names = [_filling_name(row) for row in variant.fillings]
    default = (
        DEFAULT_FILLING if DEFAULT_FILLING in {slugify(n) for n in names} else slugify(names[0])
    )
    options = []
    for name in names:
        slug = slugify(name)
        if slug == "no-filling":
            options.append(
                Option(slug=slug, label="No filling", action="select", is_default=slug == default)
            )
            continue
        component = _component(components, name, _filling_class(name))
        options.append(
            Option(
                slug=slug,
                label=name,
                action="select",
                is_default=slug == default,
                component_slug=component.slug,
            )
        )
    return OptionGroup(
        slug="filling", name="Filling", min_select=1, max_select=1, options=tuple(options)
    )


def _heat_group(variant: _VariantBuilder) -> OptionGroup | None:
    if variant.spicy is None:
        return None
    return OptionGroup(
        slug="heat",
        name="Heat",
        min_select=1,
        max_select=1,
        options=(
            Option(slug="mild", label="Mild", action="select", is_default=True),
            Option(slug="spicy", label="Spicy", action="select", delta=_delta_fact(variant.spicy)),
        ),
    )


def _swap_group(variant: _VariantBuilder, components: dict[str, Component]) -> OptionGroup:
    options = []
    for row in variant.swaps:
        match = _SWAP_ROW.match(row.label)
        assert match is not None
        old = _component(components, _TAG.sub("", match.group("old")), None)
        new = _component(components, _TAG.sub("", match.group("new")), None)
        options.append(
            Option(
                slug=f"swap-{old.slug}-for-{new.slug}",
                label=row.label,
                action="swap",
                component_slug=new.slug,
                replaces_component_slug=old.slug,
                delta=_delta_fact(row),
            )
        )
    return OptionGroup(
        slug="swaps", name="Swaps", min_select=0, max_select=None, options=tuple(options)
    )


def _extras_group(variant: _VariantBuilder, components: dict[str, Component]) -> OptionGroup:
    options = []
    for name, row in variant.extras:
        filling = _FILLING_ROW.match(name)
        component_name = filling.group("filling") if filling else name
        component = _component(components, component_name, None)
        label = f"Extra {component_name}" if filling else component_name
        options.append(
            Option(
                slug=f"extra-{component.slug}",
                label=label,
                action="add",
                component_slug=component.slug,
                delta=_delta_fact(row),
            )
        )
    return OptionGroup(
        slug="extras", name="Extras", min_select=0, max_select=None, options=tuple(options)
    )


# Facts and components -------------------------------------------------------------------


def _nutrients(row: TableRow) -> Nutrients:
    v = row.values
    return Nutrients(
        energy_kj=v["energy_kj"],
        energy_kcal=v["energy_kcal"],
        protein_g=v["protein_g"],
        fat_total_g=v["fat_total_g"],
        fat_saturated_g=v["fat_saturated_g"],
        carbohydrate_g=v["carbohydrate_g"],
        sugars_g=v["sugars_g"],
        fibre_g=v["fibre_g"],
        sodium_mg=v["sodium_mg"],
    )


def _source_values(row: TableRow) -> dict[str, str]:
    return {"label": row.label, "values": " ".join(row.raw)}


def _serving_fact(row: TableRow) -> NutritionFact:
    return NutritionFact(
        basis="per_serving",
        nutrients=_nutrients(row),
        serving_quantity=row.values["serve_g"],
        serving_unit="g",
        source_locator=row.locator,
        source_values=_source_values(row),
    )


def _delta_fact(row: TableRow) -> NutritionFact:
    grams = row.values["serve_g"]
    return NutritionFact(
        basis="delta",
        nutrients=_nutrients(row),
        serving_quantity=grams if grams > 0 else None,
        serving_unit="g" if grams > 0 else None,
        source_locator=row.locator,
        source_values=_source_values(row),
    )


def _filling_name(row: TableRow) -> str:
    match = _FILLING_ROW.match(row.label)
    assert match is not None
    return match.group("filling")


def _filling_class(name: str) -> ComponentClass:
    lowered = name.lower()
    if "vegetable" in lowered:
        return "vegetable"
    if lowered == "cheese":
        return "cheese"
    return "protein"


_CLASS_KEYWORDS: tuple[tuple[str, ComponentClass], ...] = (
    ("rice", "base"),
    ("bean", "legume"),
    ("cheese", "cheese"),
    ("queso", "sauce"),
    ("mayo", "sauce"),
    ("sauce", "sauce"),
    ("salsa", "sauce"),
    ("guacamole", "topping"),
    ("corn chips", "topping"),
    ("tender", "protein"),
    ("chicken", "protein"),
    ("beef", "protein"),
    ("pork", "protein"),
    ("vegetable", "vegetable"),
    ("bacon", "protein"),
    ("egg", "protein"),
)


def _component(
    components: dict[str, Component], name: str, component_class: ComponentClass | None
) -> Component:
    slug = slugify(name)
    if slug not in components:
        lowered = name.lower()
        inferred: ComponentClass = next(
            (cls for word, cls in _CLASS_KEYWORDS if word in lowered), "other"
        )
        components[slug] = Component(
            slug=slug, name=name, component_class=component_class or inferred
        )
    return components[slug]


def _size_rank(size: str) -> int:
    return SIZE_ORDER.index(size) if size in SIZE_ORDER else len(SIZE_ORDER)


def _unmapped(row: TableRow, reason: str) -> Issue:
    return Issue("unmapped_row", "warning", reason, {"at": row.locator})
