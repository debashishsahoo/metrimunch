from metrimunch_ingest.adapters.gyg.mapping import map_rows
from metrimunch_ingest.adapters.gyg.tables import COLUMNS, TableRow
from metrimunch_ingest.validate.menu_rules import check_menu_item


def row(section: str, label: str, *values: float, change: bool = False, page: int = 17) -> TableRow:
    return TableRow(
        section=section,
        label=label,
        values=dict(zip(COLUMNS, values, strict=True)),
        raw=tuple(str(v) for v in values),
        page=page,
        is_change=change,
    )


CHICKEN = (455, 2760, 659, 43.8, 20.5, 7.9, 74.1, 3.5, 6.3, 1700)
BEEF = (455, 2990, 714, 32.2, 30.5, 13.5, 77.0, 4.2, 7.2, 1690)
SPICY = (15, 70, 17, 0.3, 0.7, 0.3, 2.2, 0.6, 0.2, 166)
BROWN_RICE = (0, -91, -22, -0.8, 1.2, 0.3, -8.1, 0.5, 1.4, -40)
EXTRA_CHICKEN = (100, 604, 144, 27.2, 5.0, 1.4, 1.2, 0.5, 0.0, 410)
BROWN_RICE_BOWL = (140, 909, 217, 4.5, 2.0, 0.4, 44.0, 0.5, 2.5, 200)
BROWN_RICE_BURRITO = (90, 584, 140, 2.9, 1.3, 0.3, 28.0, 0.3, 1.6, 130)


def bowl_rows() -> list[TableRow]:
    return [
        row("BOWL", "Mild Ground Beef", *BEEF),
        row("BOWL", "Mild Grilled Chicken", *CHICKEN),
        row("BOWL", "For spicy add", *SPICY, change=True),
        row("BOWL", "Swap White Rice for Brown Rice", *BROWN_RICE, change=True),
        row(
            "BURRITO",
            "Mild Grilled Chicken",
            480,
            3240,
            773,
            48.3,
            23.5,
            11.5,
            91.0,
            5.7,
            7.0,
            1950,
        ),
        row("EXTRAS - REG BURRITOS, BOWLS & SALADS", "Mild Grilled Chicken", *EXTRA_CHICKEN),
        row("EXTRAS - REG BURRITOS, BOWLS & SALADS", "Brown Rice (Bowl)", *BROWN_RICE_BOWL),
        row("EXTRAS - REG BURRITOS, BOWLS & SALADS", "Brown Rice (Burrito)", *BROWN_RICE_BURRITO),
    ]


def test_fillings_become_options_and_official_builds() -> None:
    mapped = map_rows(bowl_rows())
    bowl = next(item for item in mapped.items if item.slug == "bowl")
    variant = bowl.variants[0]

    filling = variant.groups[0]
    assert [o.slug for o in filling.options] == ["ground-beef", "grilled-chicken"]
    # Grilled chicken is the standard build even though it isn't listed first.
    assert [o.slug for o in filling.options if o.is_default] == ["grilled-chicken"]
    standard = next(c for c in variant.configurations if c.is_standard)
    assert standard.option_slugs == ("grilled-chicken", "mild")
    assert standard.facts[0].nutrients.protein_g == 43.8
    assert standard.facts[0].serving_quantity == 455
    assert check_menu_item(bowl) == []


def test_spicy_and_swap_rows_become_options_with_official_deltas() -> None:
    variant = next(i for i in map_rows(bowl_rows()).items if i.slug == "bowl").variants[0]
    groups = {group.slug: group for group in variant.groups}

    spicy = next(o for o in groups["heat"].options if o.slug == "spicy")
    assert spicy.delta is not None and spicy.delta.basis == "delta"
    assert spicy.delta.nutrients.energy_kj == 70

    swap = groups["swaps"].options[0]
    assert (swap.action, swap.replaces_component_slug, swap.component_slug) == (
        "swap",
        "white-rice",
        "brown-rice",
    )
    assert swap.delta is not None and swap.delta.nutrients.energy_kj == -91
    assert swap.delta.serving_quantity is None  # A "0 g" change has no portion.


def test_extras_attach_only_where_the_guide_says() -> None:
    items = {item.slug: item for item in map_rows(bowl_rows()).items}
    bowl_extras = {
        o.label for g in items["bowl"].variants[0].groups if g.slug == "extras" for o in g.options
    }
    burrito_extras = {
        o.label
        for g in items["burrito"].variants[0].groups
        if g.slug == "extras"
        for o in g.options
    }
    assert bowl_extras == {"Extra Grilled Chicken", "Brown Rice"}
    assert burrito_extras == {"Extra Grilled Chicken", "Brown Rice"}
    bowl_rice = next(
        o for g in items["bowl"].variants[0].groups if g.slug == "extras" for o in g.options
        if o.label == "Brown Rice"
    )  # fmt: skip
    assert bowl_rice.delta is not None and bowl_rice.delta.serving_quantity == 140


def test_mini_sections_become_a_second_size_of_the_same_item() -> None:
    rows = [
        *bowl_rows(),
        row(
            "MINI BOWL",
            "Mild Grilled Chicken",
            230,
            1500,
            358,
            22.0,
            10.0,
            4.0,
            40.0,
            2.0,
            3.0,
            900,
        ),
    ]
    bowl = next(i for i in map_rows(rows).items if i.slug == "bowl")
    assert [(v.slug, v.is_default) for v in bowl.variants] == [("mini", False), ("regular", True)]


def test_unknown_sections_and_rows_are_reported_not_guessed() -> None:
    rows = [
        *bowl_rows(),
        row("MYSTERY SECTION", "Something", *CHICKEN),
        row("BOWL", "Chef's special", *CHICKEN),
    ]
    issues = map_rows(rows).issues
    assert {(i.code, i.details["at"]) for i in issues} == {
        ("unmapped_row", "p17 · MYSTERY SECTION · Something"),
        ("unmapped_row", "p17 · BOWL · Chef's special"),
    }


def test_simple_sections_group_sizes_into_one_item() -> None:
    rows = [
        row("SIDES", "Small Guacamole", 92, 691, 165, 1.6, 15.0, 3.0, 2.5, 0.6, 5.0, 200),
        row("SIDES", "Large Guacamole", 285, 2140, 511, 5.0, 46.0, 9.0, 7.7, 1.9, 15.0, 600),
    ]
    guac = map_rows(rows).items[0]
    assert guac.name == "Guacamole"
    assert [v.size_label for v in guac.variants] == ["Small", "Large"]
    assert [v.is_default for v in guac.variants] == [True, False]
