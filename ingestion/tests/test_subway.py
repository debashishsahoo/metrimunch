"""Reading Subway's guide, on synthetic lines that imitate its layout."""

from __future__ import annotations

from pathlib import Path

import pytest
from layout import line, numbers_at

from metrimunch_ingest.adapters.subway import adapter as subway_adapter
from metrimunch_ingest.adapters.subway import tables
from metrimunch_ingest.extract.pdf_lines import Line


def values(*numbers: str) -> list[tuple[float, str]]:
    return numbers_at(400.0, 40.0, list(numbers))


# Serve g, kJ, kcal, protein, fat, sat fat, carbs, sugars, fibre, sodium.
STRIPS_SUB = ("239", "1600", "382", "25.8", "13.3", "4.5", "38.3", "4.9", "3.9", "688")
STRIPS_100 = ("100", "669", "160", "10.8", "5.6", "1.9", "16.0", "2.1", "1.6", "288")
PARTS = {
    "Subway 6-Inch® Wheat Bread": ("69.0", "814", "195", "7.5", "2.1", "0.3", "35.0", "2.6", "2.7", "271"),
    "Subway 6-Inch® White Bread": ("67.0", "817", "195", "7.4", "2.1", "0.3", "35.2", "2.7", "1.8", "239"),
    "Chicken Strips": ("64.0", "306", "73.1", "14.1", "1.8", "0.6", "0.3", "0.3", "0.3", "241"),
    "Natural Cheddar Cheese (slices)": ("14.3", "236", "56.4", "3.4", "4.8", "2.9", "0.1", "0.1", "0.0", "102"),
    "Mayonnaise": ("15.0", "184", "43.9", "0.1", "4.6", "0.7", "0.6", "0.0", "0.0", "65.8"),
    "Lettuce": ("21.0", "12.3", "2.9", "0.2", "0.0", "0.0", "0.4", "0.4", "0.3", "2.0"),
    "Tomato (3 wheels)": ("35.0", "26.4", "6.3", "0.3", "0.1", "0.0", "1.0", "1.0", "0.4", "2.0"),
    "Cucumber (3 slices)": ("14.0", "8.8", "2.1", "0.1", "0.0", "0.0", "0.3", "0.3", "0.1", "1.0"),
    "Carrot": ("7.0", "12.0", "2.9", "0.1", "0.0", "0.0", "0.5", "0.4", "0.2", "3.0"),
}  # fmt: skip


def guide(*, strips_sub: tuple[str, ...] = STRIPS_SUB) -> list[Line]:
    lines = [
        line(1, 10, (300.0, "AUSTRALIA NUTRITION INFORMATION")),
        line(1, 20, (320.0, "May 2026")),
        line(1, 30, (400.0, "Serving Size (g) Energy (kJ)")),
        line(1, 40, (20.0, "AVG QTY Per Serve"), (900.0, "Carb. (g)")),
        line(1, 50, (20.0, "Subway 6-Inch® Subs"), (400.0, "Double values for approximate")),
        line(1, 60, (20.0, "Chicken Strips")),
        # The recipe runs over two lines, with the values on the first of them.
        line(1, 70, (20.0, "(natural cheddar cheese, lettuce tomato, cucumber, carrot, mayonnaise on wheat"), *values(*strips_sub)),
        line(1, 80, (20.0, "bread)")),
        line(1, 90, (20.0, "Breads")),
        line(1, 100, (20.0, "Subway 6-Inch® Wheat Bread"), *values(*PARTS["Subway 6-Inch® Wheat Bread"])),
        line(1, 110, (20.0, "Subway 6-Inch® White Bread"), *values(*PARTS["Subway 6-Inch® White Bread"])),
        # A heading with a note on the same line.
        line(1, 120, (20.0, "Meat, Poultry, Egg, Seafood & Vegetarian Items"), (400.0, "Amount on Subway 6-Inch® Sub")),
        line(1, 130, (20.0, "Chicken Strips"), *values(*PARTS["Chicken Strips"])),
        line(1, 140, (20.0, "Sauces & Dressings")),
        line(1, 150, (20.0, "Mayonnaise"), *values(*PARTS["Mayonnaise"])),
        line(1, 160, (20.0, "Cheeses")),
        line(1, 170, (20.0, "Natural Cheddar Cheese (slices)"), *values(*PARTS["Natural Cheddar Cheese (slices)"])),
        line(1, 180, (20.0, "Vegetables")),
        *[
            line(1, 190 + i * 10, (20.0, name), *values(*PARTS[name]))
            for i, name in enumerate(["Lettuce", "Tomato (3 wheels)", "Cucumber (3 slices)", "Carrot"])
        ],
        line(2, 10, (20.0, "AVG QTY Per 100g"), (900.0, "Carb. (g)")),
        line(2, 20, (20.0, "Subway® Subs")),
        line(2, 30, (20.0, "Chicken Strips")),
        line(2, 40, (20.0, "(natural cheddar cheese, lettuce tomato, cucumber, carrot, mayonnaise on wheat bread)"), *values(*STRIPS_100)),
    ]  # fmt: skip
    return lines


@pytest.fixture
def read_from(monkeypatch: pytest.MonkeyPatch):  # type: ignore[no-untyped-def]
    def install(lines: list[Line]) -> None:
        monkeypatch.setattr(tables, "read_lines", lambda _path: lines)
        monkeypatch.setattr(subway_adapter, "read_lines", lambda _path, _pages=None: lines)
        # There's no real file to fingerprint.
        monkeypatch.setattr(subway_adapter, "sha256_of", lambda _path: "0" * 64)

    return install


def test_rows_join_recipes_across_lines_and_follow_headings(read_from) -> None:  # type: ignore[no-untyped-def]
    read_from(guide())
    rows, effective = tables.read_rows(Path("unused.pdf"))
    assert effective == "May 2026"
    sub = next(row for row in rows if row.section == "subs" and row.basis == "per_serving")
    assert sub.name == "Chicken Strips"
    assert sub.description.endswith("on wheat bread)")
    assert sub.values["energy_kcal"] == 382
    # The protein row is under its heading even though the heading carries a note.
    assert any(row.section == "proteins" and row.name == "Chicken Strips" for row in rows)
    assert any(row.section == "subs" and row.basis == "per_100g" for row in rows)


def test_a_sub_whose_parts_add_up_can_be_customised(read_from) -> None:  # type: ignore[no-untyped-def]
    read_from(guide())
    result = subway_adapter.SubwayNutritionAdapter().read(Path("unused.pdf"), None)
    item = result.document.items[0]
    variant = item.variants[0]
    assert item.name == "Chicken Strips Sub"
    assert result.issues == []
    groups = {group.slug: group for group in variant.groups}
    bread = {option.slug: option for option in groups["bread"].options}
    assert bread["subway-6-inch-wheat-bread"].is_default
    # Swapping bread is the difference between the two published breads.
    white = bread["subway-6-inch-white-bread"].delta
    assert white is not None and white.verification_status == "official_derived"
    assert white.nutrients.energy_kj == pytest.approx(817 - 814)
    extra = groups["extra-protein"].options[0]
    assert extra.label == "Extra chicken strips"
    assert extra.delta is not None and extra.delta.nutrients.protein_g == 14.1
    no_mayo = next(o for o in groups["sauces"].options if o.slug == "no-mayonnaise")
    assert no_mayo.delta is not None and no_mayo.delta.nutrients.energy_kj == -184
    # Both the per-serve and per-100 g figures are kept for the standard build.
    assert {fact.basis for fact in variant.configurations[0].facts} == {"per_serving", "per_100g"}


def test_a_sub_whose_parts_do_not_add_up_is_offered_as_published(read_from) -> None:  # type: ignore[no-untyped-def]
    altered = ("239", "1800", "430", *STRIPS_SUB[3:])
    read_from(guide(strips_sub=altered))
    result = subway_adapter.SubwayNutritionAdapter().read(Path("unused.pdf"), None)
    variant = result.document.items[0].variants[0]
    assert variant.groups == ()
    assert [issue.code for issue in result.issues] == ["recipe_unmatched"]


def test_reads_the_month_the_guide_is_for(read_from) -> None:  # type: ignore[no-untyped-def]
    read_from(guide())
    assert (
        str(subway_adapter.SubwayNutritionAdapter().effective_date(Path("unused.pdf")))
        == "2026-05-01"
    )
