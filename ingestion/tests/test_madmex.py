import json
from pathlib import Path

import pytest

from metrimunch_ingest.adapters.base import NotThisSourceError
from metrimunch_ingest.adapters.madmex.adapter import MadMexCalculatorAdapter

FIELDS = (
    "energy",
    "calories",
    "protein",
    "fat_total",
    "fat_saturated",
    "carbohydrate",
    "sugar",
    "sodium",
)


def _ingredient(
    name: str, category: str, serve: tuple[float, ...], hundred: tuple[float, ...]
) -> dict[str, object]:
    return {
        "name": name,
        "category": category,
        "size": "small" if name.endswith("(SML)") else "regular",
        "perServing": {field: str(value) for field, value in zip(FIELDS, serve, strict=True)},
        "per100g": {field: str(value) for field, value in zip(FIELDS, hundred, strict=True)},
    }


def _snapshot(tmp_path: Path) -> Path:
    """A burrito of tortilla, rice and mild salsa, two fillings, a second salsa and guacamole."""
    snapshot = {
        "chain": "mad-mex",
        "capturedAt": "2026-12-01T06:00:00Z",
        "sourceUrl": "https://www.madmex.com.au/nutritioncalculator/",
        "products": [
            {
                "name": "BURRITO",
                "size": "regular",
                "ingredients": ["Tortilla", "Brown Rice", "Mild Salsa (Fire-Roasted Tomato)"],
            }
        ],
        "ingredients": [
            _ingredient(
                "Tortilla",
                "extras",
                (1000, 239, 7, 8, 3, 40, 2, 500),
                (1250, 299, 9, 10, 4, 50, 2.5, 625),
            ),
            _ingredient(
                "Brown Rice",
                "extras",
                (800, 191, 4, 3, 1, 38, 0, 200),
                (680, 163, 3, 3, 1, 32, 0, 170),
            ),
            _ingredient(
                "Mild Salsa (Fire-Roasted Tomato)",
                "ingredients",
                (40, 10, 0.3, 0, 0, 2, 1, 100),
                (110, 26, 1, 0, 0, 5, 3, 280),
            ),
            _ingredient(
                "Salsa Verde Tomatillo",
                "ingredients",
                (110, 26, 0, 0, 0, 5, 4, 150),
                (370, 88, 0, 0, 0, 17, 13, 500),
            ),
            _ingredient(
                "Guacamole",
                "ingredients",
                (360, 86, 1, 8, 1, 1, 0, 120),
                (600, 143, 2, 13, 2, 2, 0, 200),
            ),
            _ingredient(
                "Chicken Chipotle",
                "fillings",
                (460, 110, 14, 6, 2, 1, 0, 400),
                (575, 137, 17, 7, 2, 1, 0, 500),
            ),
            # Published with its protein figure in the Calories column, as Mad Mex's beef was.
            _ingredient(
                "Beef Barbacoa",
                "fillings",
                (410, 15.9, 15.9, 3, 1, 2, 1, 450),
                (512, 122, 20, 3, 1, 3, 1, 560),
            ),
        ],
    }
    path = tmp_path / "madmex.json"
    path.write_text(json.dumps(snapshot))
    return path


def test_each_filling_is_a_build_summed_from_the_published_ingredients(tmp_path: Path) -> None:
    result = MadMexCalculatorAdapter().read(_snapshot(tmp_path), None)
    (burrito,) = result.document.items
    (regular,) = burrito.variants
    builds = {c.label: c for c in regular.configurations}

    chicken = builds["With chicken chipotle"]
    assert chicken.is_standard
    (fact,) = chicken.facts
    assert fact.nutrients.energy_kj == 1000 + 800 + 40 + 460
    assert fact.nutrients.protein_g == pytest.approx(7 + 4 + 0.3 + 14)
    assert fact.verification_status == "official_derived"


def test_a_kcal_that_contradicts_its_own_kj_is_replaced_openly(tmp_path: Path) -> None:
    result = MadMexCalculatorAdapter().read(_snapshot(tmp_path), None)
    (burrito,) = result.document.items
    beef = next(c for c in burrito.variants[0].configurations if c.label == "With beef barbacoa")
    (fact,) = beef.facts

    assert fact.nutrients.energy_kcal == pytest.approx(239 + 191 + 10 + 410 / 4.184, abs=0.1)
    assert fact.derivation is not None and "Beef Barbacoa" in fact.derivation["corrections"]
    assert [issue.code for issue in result.issues] == ["source_kcal_replaced"]


def test_changes_are_the_published_values(tmp_path: Path) -> None:
    result = MadMexCalculatorAdapter().read(_snapshot(tmp_path), None)
    groups = {g.slug: g for g in result.document.items[0].variants[0].groups}

    verde = next(o for o in groups["salsa"].options if o.slug == "salsa-verde-tomatillo")
    assert verde.delta is not None and verde.delta.nutrients.energy_kj == 110 - 40
    guac = next(o for o in groups["extras"].options if o.slug == "add-guacamole")
    assert guac.delta is not None and guac.delta.nutrients.energy_kj == 360
    no_rice = next(o for o in groups["leave-off"].options if o.slug == "no-brown-rice")
    assert no_rice.delta is not None and no_rice.delta.nutrients.energy_kj == -800
    # The tortilla holds it together, so it can't be left off.
    assert all("tortilla" not in o.slug for o in groups["leave-off"].options)


def test_other_files_are_refused(tmp_path: Path) -> None:
    other = tmp_path / "other.json"
    other.write_text(json.dumps({"chain": "someone-else"}))

    assert MadMexCalculatorAdapter().effective_date(other) is None
    with pytest.raises(NotThisSourceError):
        MadMexCalculatorAdapter().read(other, None)
