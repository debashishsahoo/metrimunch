"""Checks on a whole menu item: structure, and consistency between related facts."""

from __future__ import annotations

from dataclasses import dataclass

from metrimunch_ingest.models import MenuItem, NutritionFact, Variant
from metrimunch_ingest.validate.nutrition_rules import Issue, check_fact


def check_menu_item(item: MenuItem) -> list[Issue]:
    issues: list[Issue] = []
    if sum(variant.is_default for variant in item.variants) != 1:
        issues.append(
            Issue(
                "default_size",
                "error",
                "A menu item needs exactly one default size.",
                {"item": item.slug},
            )
        )
    for variant in item.variants:
        issues.extend(_check_variant(item, variant))
    return issues


def _check_variant(item: MenuItem, variant: Variant) -> list[Issue]:
    where = f"{item.slug}/{variant.slug}"
    issues: list[Issue] = []

    if sum(config.is_standard for config in variant.configurations) != 1:
        issues.append(
            Issue(
                "standard_build",
                "error",
                "Each size needs exactly one standard build.",
                {"variant": where},
            )
        )

    option_slugs: set[str] = set()
    for group in variant.groups:
        slugs = [option.slug for option in group.options]
        if len(slugs) != len(set(slugs)):
            issues.append(
                Issue(
                    "duplicate_option",
                    "error",
                    "Two options share a slug.",
                    {"variant": where, "group": group.slug},
                )
            )
        option_slugs.update(slugs)
        defaults = sum(option.is_default for option in group.options)
        if group.min_select == 1 and group.max_select == 1 and defaults != 1:
            issues.append(
                Issue(
                    "group_default",
                    "error",
                    "A choose-one group needs one default.",
                    {"variant": where, "group": group.slug},
                )
            )
        for option in group.options:
            if option.delta is not None:
                issues.extend(_located(check_fact(option.delta), where, option.slug))

    for config in variant.configurations:
        unknown = set(config.option_slugs) - option_slugs
        if unknown:
            issues.append(
                Issue(
                    "unknown_option",
                    "error",
                    "A build refers to an option that doesn't exist.",
                    {"variant": where, "options": ", ".join(sorted(unknown))},
                )
            )
        for fact in config.facts:
            issues.extend(_located(check_fact(fact), where, config.label))
        issues.extend(_serving_consistency(config.facts, where, config.label))
    return issues


def _serving_consistency(facts: tuple[NutritionFact, ...], where: str, label: str) -> list[Issue]:
    """When a build has both per-serve and per-100 g values, they should imply the same serve weight.

    Each nutrient gives an implied weight (per serve ÷ per 100 g × 100). If
    energy and protein disagree, a value was probably read from the wrong column.
    """
    by_basis = {fact.basis: fact.nutrients for fact in facts}
    serving, per_100 = by_basis.get("per_serving"), by_basis.get("per_100g")
    if serving is None or per_100 is None:
        return []
    implied = []
    for key in ("energy_kj", "protein_g", "carbohydrate_g"):
        s, p = getattr(serving, key), getattr(per_100, key)
        if s is not None and p:
            implied.append(s / p * 100)
    if len(implied) < 2:
        return []
    spread = (max(implied) - min(implied)) / max(implied)
    if spread <= 0.10:
        return []
    return [
        Issue(
            "serving_inconsistent",
            "warning",
            "Per-serve and per-100 g values imply different serve weights.",
            {
                "variant": where,
                "build": label,
                "implied_grams": ", ".join(f"{g:.0f}" for g in implied),
            },
        )
    ]


STRUCTURAL_CODES = {
    "default_size",
    "standard_build",
    "group_default",
    "unknown_option",
    "duplicate_option",
}


@dataclass(frozen=True)
class Quarantined:
    """An item with every build that failed validation removed."""

    item: MenuItem | None
    withheld: int


def without_failed_builds(item: MenuItem, issues: list[Issue]) -> Quarantined:
    """Withholds the smallest unit an error affects, so one bad cell doesn't hide a whole menu item.

    An error in a build removes that build. An error in an option's change
    removes the option (and any build that uses it). A size that loses its
    standard build is removed, and losing the default size, or any structural
    error, removes the item. Warnings never remove anything.
    """
    errors = [issue for issue in issues if issue.severity == "error"]
    if not errors:
        return Quarantined(item, 0)
    if any(issue.code in STRUCTURAL_CODES for issue in errors):
        return Quarantined(None, 1)

    bad = {(str(issue.details.get("variant")), str(issue.details.get("at"))) for issue in errors}
    withheld = 0
    variants: list[Variant] = []
    for variant in item.variants:
        where = f"{item.slug}/{variant.slug}"
        groups = []
        bad_options: set[str] = set()
        for group in variant.groups:
            options = tuple(o for o in group.options if (where, o.slug) not in bad)
            bad_options.update(o.slug for o in group.options if (where, o.slug) in bad)
            groups.append(group.model_copy(update={"options": options}))
        configurations = tuple(
            c
            for c in variant.configurations
            if (where, c.label) not in bad and not bad_options.intersection(c.option_slugs)
        )
        withheld += len(variant.configurations) - len(configurations) + len(bad_options)
        if not any(c.is_standard for c in configurations):
            if variant.is_default:
                return Quarantined(None, withheld + 1)
            withheld += 1
            continue
        variants.append(
            variant.model_copy(update={"groups": tuple(groups), "configurations": configurations})
        )
    return Quarantined(item.model_copy(update={"variants": tuple(variants)}), withheld)


def _located(issues: list[Issue], where: str, label: str) -> list[Issue]:
    return [
        Issue(i.code, i.severity, i.message, {**i.details, "variant": where, "at": label})
        for i in issues
    ]
