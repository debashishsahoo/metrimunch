"""Checks on individual nutrition facts.

Each rule looks at one fact and returns zero or more issues. Errors stop a
record from being promoted; warnings let it through but leave an open issue
for a person to review. Thresholds are deliberately loose enough to accept
normal rounding on published labels and tight enough to catch misreads.
"""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass, field
from typing import Literal

from metrimunch_ingest.models import NutritionFact

KJ_PER_KCAL = 4.184
# Atwater general factors used on Australian labels (FSANZ Schedule 11), kJ per gram.
KJ_PER_G = {"protein": 17.0, "carbohydrate": 17.0, "fat": 37.0, "fibre": 8.0}
# Pure fat is about 3,700 kJ per 100 g, so no food can exceed this.
MAX_KJ_PER_100 = 3800.0


@dataclass(frozen=True)
class Issue:
    code: str
    severity: Literal["error", "warning"]
    message: str
    details: dict[str, float | str] = field(default_factory=dict)


Rule = Callable[[NutritionFact], list[Issue]]


def _is_absolute(fact: NutritionFact) -> bool:
    return fact.basis != "delta"


def energy_units_agree(fact: NutritionFact) -> list[Issue]:
    """kJ and kcal printed side by side must describe the same energy."""
    kj, kcal = fact.nutrients.energy_kj, fact.nutrients.energy_kcal
    if kj is None or kcal is None or (abs(kj) < 50 and abs(kcal) < 12):
        return []  # Tiny values are dominated by rounding.
    expected_kj = kcal * KJ_PER_KCAL
    gap = abs(kj - expected_kj) / max(abs(kj), abs(expected_kj))
    details: dict[str, float | str] = {
        "energy_kj": kj,
        "energy_kcal": kcal,
        "relative_gap": round(gap, 3),
    }
    if gap > 0.10:
        return [
            Issue(
                "energy_units_disagree",
                "error",
                "kJ and kcal describe different energies.",
                details,
            )
        ]
    if gap > 0.03:
        return [
            Issue(
                "energy_units_drift",
                "warning",
                "kJ and kcal differ by more than rounding.",
                details,
            )
        ]
    return []


def per_100_within_physical_limits(fact: NutritionFact) -> list[Issue]:
    """Per 100 g or ml, energy can't exceed pure fat and macronutrients can't exceed 100 g."""
    if fact.basis not in ("per_100g", "per_100ml"):
        return []
    n = fact.nutrients
    issues: list[Issue] = []
    if n.energy_kj is not None and n.energy_kj > MAX_KJ_PER_100:
        issues.append(
            Issue(
                "energy_above_physical_limit",
                "error",
                "More energy per 100 than any food can contain.",
                {"energy_kj": n.energy_kj},
            )
        )
    if n.energy_kcal is not None and n.energy_kcal * KJ_PER_KCAL > MAX_KJ_PER_100:
        issues.append(
            Issue(
                "energy_above_physical_limit",
                "error",
                "More energy per 100 than any food can contain.",
                {"energy_kcal": n.energy_kcal},
            )
        )
    total = sum(
        v for v in (n.protein_g, n.carbohydrate_g, n.fat_total_g, n.fibre_g) if v is not None
    )
    if total > 100.5:
        issues.append(
            Issue(
                "macros_above_100g",
                "error",
                "Macronutrients add up to more than 100 g per 100.",
                {"total_g": round(total, 1)},
            )
        )
    return issues


def no_negative_amounts(fact: NutritionFact) -> list[Issue]:
    if not _is_absolute(fact):
        return []
    negatives = {k: v for k, v in fact.nutrients.model_dump().items() if v is not None and v < 0}
    if negatives:
        return [
            Issue(
                "negative_amount",
                "error",
                "Absolute amounts can't be negative.",
                {k: float(v) for k, v in negatives.items()},
            )
        ]
    return []


def parts_within_totals(fact: NutritionFact) -> list[Issue]:
    """Sugars are part of carbohydrate; saturated fat is part of total fat."""
    if not _is_absolute(fact):
        return []
    n = fact.nutrients
    issues: list[Issue] = []
    if (
        n.sugars_g is not None
        and n.carbohydrate_g is not None
        and n.sugars_g > n.carbohydrate_g + 0.1
    ):
        issues.append(
            Issue(
                "sugars_exceed_carbohydrate",
                "error",
                "Sugars exceed total carbohydrate.",
                {"sugars_g": n.sugars_g, "carbohydrate_g": n.carbohydrate_g},
            )
        )
    if (
        n.fat_saturated_g is not None
        and n.fat_total_g is not None
        and n.fat_saturated_g > n.fat_total_g + 0.1
    ):
        issues.append(
            Issue(
                "saturated_exceeds_total_fat",
                "error",
                "Saturated fat exceeds total fat.",
                {"fat_saturated_g": n.fat_saturated_g, "fat_total_g": n.fat_total_g},
            )
        )
    return issues


def energy_matches_macronutrients(fact: NutritionFact) -> list[Issue]:
    """Stated energy should be close to energy calculated from protein, carbohydrate, fat and fibre.

    A large gap usually means a misread column. Alcohol also contributes
    energy, so drinks get a wider tolerance on the low side.
    """
    if not _is_absolute(fact):
        return []
    n = fact.nutrients
    if None in (n.energy_kj, n.protein_g, n.carbohydrate_g, n.fat_total_g):
        return []
    assert n.energy_kj is not None and n.protein_g is not None
    assert n.carbohydrate_g is not None and n.fat_total_g is not None
    calculated = (
        n.protein_g * KJ_PER_G["protein"]
        + n.carbohydrate_g * KJ_PER_G["carbohydrate"]
        + n.fat_total_g * KJ_PER_G["fat"]
        + (n.fibre_g or 0) * KJ_PER_G["fibre"]
    )
    gap = n.energy_kj - calculated
    if abs(gap) <= max(150.0, 0.15 * n.energy_kj):
        return []
    return [
        Issue(
            "energy_macro_mismatch",
            "warning",
            "Stated energy is far from energy calculated from the macronutrients.",
            {"stated_kj": n.energy_kj, "calculated_kj": round(calculated)},
        )
    ]


def delta_is_plausible(fact: NutritionFact) -> list[Issue]:
    """A single change to a meal shouldn't add or remove more than a meal's worth of energy."""
    if fact.basis != "delta" or fact.nutrients.energy_kj is None:
        return []
    if abs(fact.nutrients.energy_kj) > 5000:
        return [
            Issue(
                "implausible_delta",
                "error",
                "A single option changes energy by over 5,000 kJ.",
                {"energy_kj": fact.nutrients.energy_kj},
            )
        ]
    return []


FACT_RULES: tuple[Rule, ...] = (
    energy_units_agree,
    per_100_within_physical_limits,
    no_negative_amounts,
    parts_within_totals,
    energy_matches_macronutrients,
    delta_is_plausible,
)


def check_fact(fact: NutritionFact) -> list[Issue]:
    return [issue for rule in FACT_RULES for issue in rule(fact)]
