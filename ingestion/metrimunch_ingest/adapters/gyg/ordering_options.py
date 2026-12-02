"""Adds the changes GYG's ordering site offers to the items from its nutrition guide.

The guide publishes whole items, filling swaps and a few extras. The ordering
site is where you actually customise: leave out the rice, cheese or corn
chips, ask for an extra serve of beans, add sour cream or a salsa. For each
of those it shows the energy of the portion used in that item (e.g. a bowl's
white rice is 1,002 kJ, a burrito's 644 kJ).

The rest of a portion's make-up is estimated from GYG's own published figures
for the same ingredient (its side of white rice, black beans, pico...), scaled
to the portion's energy. A few ingredients have no GYG profile: cheese uses
Mad Mex's published shredded cheese; small vegetable portions (under 60 kJ)
count their energy as carbohydrate. Every such value is labelled estimated
with its method; a change with no basis at all is offered without nutrition.
"""

from __future__ import annotations

import re
from dataclasses import dataclass

from metrimunch_ingest.adapters.gyg_ordering.mapping import normalise, standard_build
from metrimunch_ingest.adapters.gyg_ordering.snapshot import Category, MenuSnapshot, Modifier
from metrimunch_ingest.models import (
    Component,
    ComponentClass,
    MenuItem,
    Nutrients,
    NutritionFact,
    Option,
    OptionGroup,
    Variant,
)
from metrimunch_ingest.ordering import Option as OrderingOption
from metrimunch_ingest.ordering import Variant as OrderingVariant
from metrimunch_ingest.slugs import slugify

SMALL_PORTION_KJ = 60

# Ingredient on the ordering site -> GYG's own published item with the same ingredient (item, size).
GUIDE_PROFILES: dict[str, tuple[str, str]] = {
    "white rice": ("white-rice", "regular"),
    "brown rice": ("brown-rice", "regular"),
    "black beans": ("black-beans", "regular"),
    "pico de gallo": ("pico-de-gallo", "medium"),
    "tomatillo": ("tomatillo-salsa", "medium"),
    "corn chips": ("corn-chips", "regular"),
    "crushed corn chips": ("corn-chips", "regular"),
    "guacamole": ("guacamole", "medium"),
    "sour cream": ("sour-cream", "regular"),
    "queso": ("queso-plain", "medium"),
    "chipotle mayo": ("chipotle-mayo", "regular"),
    "herb mayo (vg)": ("herb-mayo", "regular"),
}

# GYG publishes no cheese profile; Mad Mex's Nutritional Calculator gives shredded cheese per 100 g.
# Cheese has no fibre, so that's taken as nil.
MAD_MEX_CHEESE = Nutrients(
    energy_kj=1650,
    energy_kcal=395,
    protein_g=23.8,
    fat_total_g=33.3,
    fat_saturated_g=20,
    carbohydrate_g=0.5,
    sugars_g=0.4,
    fibre_g=0,
    sodium_mg=712,
)

CLASSES: dict[str, ComponentClass] = {
    "white rice": "base",
    "brown rice": "base",
    "black beans": "legume",
    "cheese": "cheese",
    "queso": "cheese",
    "corn chips": "topping",
    "crushed corn chips": "topping",
    "guacamole": "topping",
    "sour cream": "sauce",
    "cos lettuce": "vegetable",
}

# Add-ons the guide already offers as extras (with its own figures), so they aren't repeated.
ALREADY_EXTRAS = {"guacamole", "queso", "crushed corn chips", "brown rice"}


@dataclass(frozen=True)
class Estimate:
    nutrients: Nutrients
    method: str


def _scaled(profile: Nutrients, kj: float) -> Nutrients:
    assert profile.energy_kj, "a profile needs its energy"
    factor = kj / profile.energy_kj
    values = profile.model_dump()
    return Nutrients(
        **{key: None if v is None else round(v * factor, 2) for key, v in values.items()}
    )


def _small_portion(kj: float) -> Nutrients:
    return Nutrients(
        energy_kj=kj,
        energy_kcal=round(kj / 4.184, 1),
        protein_g=0,
        carbohydrate_g=round(kj / 17, 2),
        sugars_g=0,
        fat_total_g=0,
        fat_saturated_g=0,
        fibre_g=0,
        sodium_mg=0,
    )


class Profiles:
    """How to estimate a portion's make-up from its energy."""

    def __init__(self, items: list[MenuItem]) -> None:
        self.guide: dict[str, tuple[str, Nutrients]] = {}
        by_slug = {item.slug: item for item in items}
        for ingredient, (item_slug, size) in GUIDE_PROFILES.items():
            item = by_slug.get(item_slug)
            variant = next((v for v in item.variants if v.slug == size), None) if item else None
            standard = (
                next((c for c in variant.configurations if c.is_standard), None)
                if variant
                else None
            )
            fact = (
                next((f for f in standard.facts if f.basis == "per_serving"), None)
                if standard
                else None
            )
            if item and fact and fact.nutrients.energy_kj:
                self.guide[ingredient] = (f"{item.name} ({size})", fact.nutrients)

    def estimate(self, name: str, kj: float | None) -> Estimate | None:
        if kj is None:
            return None
        key = normalise(name)
        if key in self.guide:
            source, profile = self.guide[key]
            return Estimate(
                _scaled(profile, kj),
                f"{kj:g} kJ from GYG's ordering menu; make-up from GYG's published {source}",
            )
        if key == "cheese":
            return Estimate(
                _scaled(MAD_MEX_CHEESE, kj),
                f"{kj:g} kJ from GYG's ordering menu; make-up from Mad Mex's published shredded "
                "cheese (GYG publishes none)",
            )
        if kj <= SMALL_PORTION_KJ:
            return Estimate(
                _small_portion(kj),
                f"{kj:g} kJ from GYG's ordering menu; a small vegetable portion, counted as "
                "carbohydrate",
            )
        return None


def _fact(estimate: Estimate | None, sign: int, locator: str) -> NutritionFact | None:
    if estimate is None:
        return None
    values = estimate.nutrients.model_dump()
    return NutritionFact(
        basis="delta",
        nutrients=Nutrients(**{k: None if v is None else v * sign for k, v in values.items()}),
        source_locator=locator,
        verification_status="estimated",
        derivation={"method": estimate.method},
    )


def _ordering_variant(item: MenuItem, variant: Variant) -> OrderingVariant:
    return OrderingVariant(
        item=item.slug,
        size=variant.slug,
        options=tuple(
            OrderingOption(
                group=group.slug,
                slug=option.slug,
                label=option.label,
                action=option.action,
                is_default=option.is_default,
            )
            for group in variant.groups
            for option in group.options
        ),
    )


class OptionBuilder:
    def __init__(self, snapshot: MenuSnapshot, items: list[MenuItem]) -> None:
        self.snapshot = snapshot
        self.profiles = Profiles(items)
        self.components: dict[str, Component] = {}

    def _component(self, name: str) -> str:
        slug = slugify(name)
        self.components.setdefault(
            slug,
            Component(slug=slug, name=name, component_class=CLASSES.get(normalise(name), "other")),
        )
        return slug

    def _locator(self, category: Category, modifier: Modifier) -> str:
        return f"GYG ordering, {self.snapshot.store.strip()}: {category.name}, {modifier.name}"

    def _modifiers(self, category: Category, ids: list[int]) -> list[Modifier]:
        found = (category.modifier(i) for i in ids)
        return [m for m in found if m is not None]

    def groups_for(self, item: MenuItem, variant: Variant) -> tuple[OptionGroup, ...]:
        found = standard_build(self.snapshot, _ordering_variant(item, variant))
        if isinstance(found, str):
            return variant.groups
        category, base, _ = found
        existing = {
            normalise(o.label).removeprefix("extra ") for g in variant.groups for o in g.options
        }

        leave_out = [
            Option(
                slug=f"no-{slugify(m.name)}",
                label=f"No {m.name.lower()}",
                action="remove",
                component_slug=self._component(m.name),
                delta=_fact(self.profiles.estimate(m.name, m.kj), -1, self._locator(category, m)),
            )
            for m in self._modifiers(category, base.remove_modifier)
        ]
        extra_serve = [
            Option(
                slug=f"extra-{slugify(m.name)}",
                label=f"Extra {m.name.lower()}",
                action="add",
                component_slug=self._component(m.name),
                delta=_fact(self.profiles.estimate(m.name, m.kj), 1, self._locator(category, m)),
            )
            for m in self._modifiers(category, base.extra_modifier)
        ]
        add_ons = [
            Option(
                slug=f"add-{slugify(m.name)}",
                label=m.name,
                action="add",
                component_slug=self._component(m.name),
                delta=_fact(self.profiles.estimate(m.name, m.kj), 1, self._locator(category, m)),
            )
            for m in self._modifiers(category, base.add_modifier)
            if not normalise(m.name).startswith("swap")
            and normalise(m.name) not in ALREADY_EXTRAS
            and normalise(m.name) not in existing
        ]

        groups = list(variant.groups)
        swaps = next((g for g in groups if g.slug == "swaps"), None)
        have = {normalise(o.label) for o in swaps.options} if swaps else set()
        new_swaps = [
            swap
            for m in self._modifiers(category, base.add_modifier)
            if (swap := self._swap(category, m, base.remove_modifier)) is not None
            and normalise(swap.label) not in have
        ]
        if new_swaps and swaps is None:
            groups.append(
                OptionGroup(
                    slug="swaps",
                    name="Swaps",
                    min_select=0,
                    max_select=None,
                    options=tuple(new_swaps),
                )
            )
        elif new_swaps and swaps is not None:
            groups[groups.index(swaps)] = swaps.model_copy(
                update={"options": (*swaps.options, *new_swaps)}
            )
        for slug, name, options in (
            ("leave-out", "Leave out", leave_out),
            ("extra-serve", "Extra serve", extra_serve),
            ("add-ons", "Add", add_ons),
        ):
            if options:
                groups.append(
                    OptionGroup(
                        slug=slug,
                        name=name,
                        min_select=0,
                        max_select=None,
                        options=tuple(options),
                    )
                )
        return tuple(groups)

    def _swap(self, category: Category, swap: Modifier, remove_ids: list[int]) -> Option | None:
        """An ordering-site swap ("Swap Rice for Cos Lettuce"): one standard ingredient out, another in."""
        match = re.match(r"^swap (.+) for (.+)$", normalise(swap.name))
        if match is None:
            return None
        old_name, new_name = match.group(1), match.group(2)
        removable = self._modifiers(category, remove_ids)
        old = next((m for m in removable if normalise(m.name).endswith(old_name)), None)
        if old is None:
            return None
        # The swap's own energy is the new ingredient's portion; otherwise use that add-on's.
        new = next((m for m in category.modifiers if normalise(m.name) == new_name), None)
        new_kj = swap.kj if swap.kj is not None else (new.kj if new else None)
        new_label = new.name if new else new_name.title()
        out = self.profiles.estimate(old.name, old.kj)
        into = self.profiles.estimate(new_label, new_kj)
        delta = None
        if out is not None and into is not None:
            totals = {
                key: None if a is None or b is None else round(b - a, 2)
                for (key, a), b in zip(
                    out.nutrients.model_dump().items(),
                    into.nutrients.model_dump().values(),
                    strict=True,
                )
            }
            delta = NutritionFact(
                basis="delta",
                nutrients=Nutrients(**totals),
                source_locator=self._locator(category, swap),
                verification_status="estimated",
                derivation={
                    "method": f"{old.name} taken out ({out.method}); "
                    f"{new_label} added ({into.method})"
                },
            )
        return Option(
            slug=f"swap-{slugify(old.name)}-for-{slugify(new_label)}",
            label=f"Swap {old.name} for {new_label}",
            action="swap",
            component_slug=self._component(new_label),
            replaces_component_slug=self._component(old.name),
            delta=delta,
        )


def add_ordering_options(
    items: list[MenuItem], snapshot: MenuSnapshot
) -> tuple[list[MenuItem], list[Component]]:
    """The items with every change the ordering site offers, and the components those use."""
    builder = OptionBuilder(snapshot, items)
    updated = [
        item.model_copy(
            update={
                "variants": tuple(
                    variant.model_copy(update={"groups": builder.groups_for(item, variant)})
                    for variant in item.variants
                )
            }
        )
        for item in items
    ]
    return updated, list(builder.components.values())
