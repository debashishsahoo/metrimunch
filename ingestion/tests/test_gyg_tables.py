from layout import line, numbers_at

from metrimunch_ingest.adapters.gyg.tables import effective_date_text, parse_lines
from metrimunch_ingest.extract.pdf_lines import Line

HEADER = (300.0, "SERVE SIZE ENERGY ENERGY PROTEIN TOTAL FAT SATURATED SUGARS FIBRE SODIUM")
UNITS = (300.0, "(g) (kJ) (Cal) (g) (g) FAT (g) (g) (g) (g) (mg)")


def row(page: int, top: float, label: str, values: list[str]) -> Line:
    return line(page, top, (20.0, label), *numbers_at(300.0, 60.0, values))


def test_reads_a_section_with_item_and_change_rows() -> None:
    lines = [
        line(17, 10, (20.0, "NUTRITIONAL INFORMATION")),
        line(17, 30, HEADER),
        line(17, 40, (20.0, "BOWL")),
        line(17, 50, UNITS),
        row(17, 60, "Mild Grilled Chicken", ["455", "2760", "659", "43.8", "20.5", "7.9", "74.1", "3.5", "6.3", "1700"]),
        row(17, 70, "For spicy add", ["+", "15", "+", "70", "+", "17", "+", "0.3", "+", "0.7", "+", "0.3", "+", "2.2", "+", "0.6", "+", "0.2", "+", "166"]),
        row(17, 80, "Swap White Rice for Brown Rice", ["0", "-", "91", "-", "22", "-", "0.8", "+", "1.2", "+", "0.3", "-", "8.1", "+", "0.5", "+", "1.4", "-", "40"]),
    ]  # fmt: skip
    rows = parse_lines(lines)

    assert [(r.section, r.label, r.is_change) for r in rows] == [
        ("BOWL", "Mild Grilled Chicken", False),
        ("BOWL", "For spicy add", True),
        ("BOWL", "Swap White Rice for Brown Rice", True),
    ]
    assert rows[0].values["protein_g"] == 43.8
    assert rows[0].values["sodium_mg"] == 1700
    assert rows[2].values["energy_kj"] == -91
    assert rows[0].locator == "p17 · BOWL · Mild Grilled Chicken"


def test_a_heading_can_share_a_line_with_column_headers_and_wrap() -> None:
    lines = [
        line(23, 30, (20.0, "EXTRAS - REG BURRITOS, BOWLS"), HEADER),
        line(23, 40, (20.0, "& SALADS"), UNITS),
        row(
            23,
            60,
            "Guacamole",
            ["70", "526", "126", "1.2", "12.0", "2.5", "1.9", "0.5", "4.0", "150"],
        ),
    ]
    rows = parse_lines(lines)
    assert rows[0].section == "EXTRAS - REG BURRITOS, BOWLS & SALADS"


def test_headings_do_not_carry_across_pages_and_continued_tables_merge() -> None:
    lines = [
        line(9, 5, (20.0, "ROTATED MATRIX JUNK")),
        line(10, 30, (20.0, "MINI ENCHILADA"), HEADER),
        row(
            10,
            60,
            "Mild Pork",
            ["395", "2800", "669", "30.0", "28.0", "14.0", "70.0", "5.0", "6.0", "1500"],
        ),
        line(11, 30, (20.0, "MINI ENCHILADA (CONTINUED)"), HEADER),
        row(
            11,
            60,
            "Mild Beef",
            ["395", "2900", "693", "31.0", "29.0", "15.0", "70.0", "5.0", "6.0", "1500"],
        ),
    ]
    rows = parse_lines(lines)
    assert [r.section for r in rows] == ["MINI ENCHILADA", "MINI ENCHILADA"]


def test_rows_with_the_wrong_number_of_values_are_ignored() -> None:
    lines = [line(5, 30, (20.0, "BOWL"), HEADER), row(5, 60, "Footnote 12 34", ["1", "2"])]
    assert parse_lines(lines) == []


def test_effective_date_is_read_from_the_footer() -> None:
    footer = line(
        3, 800, (20.0, "Information is based on standard products, current at October 29, 2026.")
    )
    assert effective_date_text([footer]) == "October 29, 2026"
