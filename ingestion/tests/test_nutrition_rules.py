from metrimunch_ingest.models import Nutrients, NutritionFact
from metrimunch_ingest.validate.nutrition_rules import (
    check_fact,
    delta_is_plausible,
    energy_matches_macronutrients,
    energy_units_agree,
    no_negative_amounts,
    parts_within_totals,
    per_100_within_physical_limits,
)


def fact(basis: str = "per_serving", **values: float | None) -> NutritionFact:
    return NutritionFact(basis=basis, nutrients=Nutrients(**values), source_locator="test")  # type: ignore[arg-type]


# GYG guide, current at 29 Oct 2026: Burrito, Mild Grilled Chicken.
GYG_CHICKEN_BURRITO = fact(
    energy_kj=3240,
    energy_kcal=773,
    protein_g=48.3,
    fat_total_g=23.5,
    fat_saturated_g=11.5,
    carbohydrate_g=91.0,
    sugars_g=5.7,
    fibre_g=7.0,
    sodium_mg=1950,
)


def codes(issues: list) -> list[str]:  # type: ignore[type-arg]
    return [issue.code for issue in issues]


def test_a_real_published_row_passes_every_rule() -> None:
    assert check_fact(GYG_CHICKEN_BURRITO) == []


def test_kj_and_kcal_rounding_is_tolerated() -> None:
    assert energy_units_agree(fact(energy_kj=3240, energy_kcal=773)) == []


def test_kj_and_kcal_that_disagree_are_an_error() -> None:
    assert codes(energy_units_agree(fact(energy_kj=3240, energy_kcal=600))) == [
        "energy_units_disagree"
    ]


def test_moderate_drift_is_a_warning() -> None:
    issues = energy_units_agree(fact(energy_kj=3240, energy_kcal=740))
    assert [(i.code, i.severity) for i in issues] == [("energy_units_drift", "warning")]


def test_zambrero_misprint_is_caught() -> None:
    # The Zambrero guide prints one per-100 g energy as "1976kcal" (≈ 8,268 kJ).
    issues = per_100_within_physical_limits(fact("per_100g", energy_kj=827, energy_kcal=1976))
    assert codes(issues) == ["energy_above_physical_limit"]
    assert "energy_units_disagree" in codes(
        check_fact(fact("per_100g", energy_kj=827, energy_kcal=1976))
    )


def test_macros_over_100g_per_100g_are_an_error() -> None:
    issues = per_100_within_physical_limits(
        fact("per_100g", protein_g=60, carbohydrate_g=30, fat_total_g=20)
    )
    assert codes(issues) == ["macros_above_100g"]


def test_per_serving_values_are_not_held_to_per_100_limits() -> None:
    assert per_100_within_physical_limits(fact(energy_kj=9000, protein_g=150)) == []


def test_negative_absolute_values_are_rejected_but_deltas_may_be_negative() -> None:
    assert codes(no_negative_amounts(fact(protein_g=-1))) == ["negative_amount"]
    assert no_negative_amounts(fact("delta", protein_g=-5)) == []


def test_parts_cannot_exceed_their_totals() -> None:
    issues = parts_within_totals(
        fact(carbohydrate_g=10, sugars_g=12, fat_total_g=5, fat_saturated_g=6)
    )
    assert codes(issues) == ["sugars_exceed_carbohydrate", "saturated_exceeds_total_fat"]


def test_energy_far_from_macronutrients_is_flagged() -> None:
    # 10 g protein, 10 g carbs, 10 g fat ≈ 710 kJ, not 3,000 kJ.
    issues = energy_matches_macronutrients(
        fact(energy_kj=3000, protein_g=10, carbohydrate_g=10, fat_total_g=10)
    )
    assert [(i.code, i.severity) for i in issues] == [("energy_macro_mismatch", "warning")]


def test_energy_check_is_skipped_when_macros_are_missing() -> None:
    assert energy_matches_macronutrients(fact(energy_kj=3000, protein_g=10)) == []


def test_huge_deltas_are_rejected() -> None:
    assert codes(delta_is_plausible(fact("delta", energy_kj=6000))) == ["implausible_delta"]
    assert delta_is_plausible(fact("delta", energy_kj=-880)) == []
