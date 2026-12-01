from pathlib import Path

import pytest
from layout import line

from metrimunch_ingest.adapters.zambrero import tables
from metrimunch_ingest.extract.pdf_lines import Line

# Two fillings at x ≈ 160 and 280, each with "per 100g" and "per serve" columns.
PER_100_A, PER_SERVE_A, PER_100_B, PER_SERVE_B = 160.0, 210.0, 280.0, 330.0


def table_lines(
    *, second_header: str = "serve", fillings: str = "Pulled Mushroom Vegetarian"
) -> list[Line]:
    return [
        line(2, 100, (40.0, "CLASSIC BURRITO (without sauce)")),
        line(2, 110, (40.0, "Choice of Filling:"), (160.0, fillings)),
        line(2, 120, (160.0, "per 100g"), (210.0, "per serve"), (280.0, "per 100g"), (330.0, f"per {second_header}")),
        # The PDF puts some kJ values on the line above the "Energy" label.
        line(2, 130, (PER_100_A, "677kJ"), (PER_100_B, "653kJ"), (PER_SERVE_B, "3240kJ")),
        line(2, 140, (40.0, "Energy"), (PER_100_A, "(162kcal)"), (PER_SERVE_A, "3360kJ"), (PER_SERVE_A + 30, "(805kcal)"),
             (PER_100_B, "(156kcal)"), (PER_SERVE_B + 30, "(776kcal)")),
        line(2, 150, (40.0, "Protein"), (PER_100_A, "7.5g"), (PER_SERVE_A, "37.2g"), (PER_100_B, "7.1g"), (PER_SERVE_B, "35.5g")),
        line(2, 160, (40.0, "Sodium"), (PER_100_A, "371mg"), (PER_SERVE_A, "1846mg"), (PER_100_B, "370mg"), (PER_SERVE_B, "1838mg")),
        line(2, 170, (40.0, "Nutrition data correct as of 03 November 2026 V7.7")),
    ]  # fmt: skip


@pytest.fixture
def read_from(monkeypatch: pytest.MonkeyPatch):  # type: ignore[no-untyped-def]
    def install(lines: list[Line]) -> None:
        monkeypatch.setattr(tables, "read_lines", lambda _path: lines)

    return install


def test_values_are_placed_by_column_position(read_from) -> None:  # type: ignore[no-untyped-def]
    read_from(table_lines())
    found, skipped, effective = tables.read_filling_tables(Path("unused.pdf"))
    assert skipped == [] and effective == "03 November 2026"
    table = found[0]
    by_column = {(c.filling, c.basis): v for c, v in zip(table.columns, table.values, strict=True)}

    serve_a = by_column[("Pulled Mushroom", "per_serving")]
    assert serve_a["energy_kj"][0] == 3360 and serve_a["energy_kcal"][0] == 805
    assert serve_a["protein_g"][0] == 37.2
    assert by_column[("Vegetarian", "per_serving")]["energy_kj"][0] == 3240
    assert by_column[("Vegetarian", "per_100g")]["sodium_mg"][0] == 370


def test_known_filling_names_stay_apart_when_printed_close_together(read_from) -> None:  # type: ignore[no-untyped-def]
    read_from(table_lines())
    table = tables.read_filling_tables(Path("unused.pdf"))[0][0]
    assert [c.filling for c in table.columns[::2]] == ["Pulled Mushroom", "Vegetarian"]


def test_per_taco_counts_as_a_serving_column(read_from) -> None:  # type: ignore[no-untyped-def]
    read_from(table_lines(second_header="taco"))
    table = tables.read_filling_tables(Path("unused.pdf"))[0][0]
    assert [c.basis for c in table.columns] == [
        "per_100g",
        "per_serving",
        "per_100g",
        "per_serving",
    ]


def test_a_value_in_the_wrong_unit_is_reported_not_stored(read_from) -> None:  # type: ignore[no-untyped-def]
    lines = table_lines()
    lines[-2] = line(2, 160, (40.0, "Sodium"), (PER_100_A, "371mg"), (PER_SERVE_A, "1846mg"), (PER_100_B, "370mg"), (PER_SERVE_B, "392g"))  # fmt: skip
    read_from(lines)
    table = tables.read_filling_tables(Path("unused.pdf"))[0][0]
    assert table.problems == ["Vegetarian: sodium_mg printed as '392g'"]
    assert "sodium_mg" not in table.values[3]


def test_irregular_tables_are_skipped(read_from) -> None:  # type: ignore[no-untyped-def]
    lines = table_lines()
    lines[2] = line(2, 120, (160.0, "per serve on burrito, bowl, nachos"))
    read_from(lines)
    found, skipped, _ = tables.read_filling_tables(Path("unused.pdf"))
    assert found == [] and skipped == ["p2 · CLASSIC BURRITO (without sauce)"]
