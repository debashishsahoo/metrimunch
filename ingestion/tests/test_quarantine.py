from metrimunch_ingest.models import (
    Configuration,
    MenuItem,
    Nutrients,
    NutritionFact,
    Option,
    OptionGroup,
    Variant,
)
from metrimunch_ingest.validate.menu_rules import check_menu_item, without_failed_builds

GOOD = Nutrients(energy_kj=2760, energy_kcal=659, protein_g=43.8)
# kJ and kcal disagree by far more than rounding: a misprint in the source.
BAD = Nutrients(energy_kj=4540, energy_kcal=1230, protein_g=61.7)


def build(
    label: str, option: str, nutrients: Nutrients, *, standard: bool = False
) -> Configuration:
    fact = NutritionFact(basis="per_serving", nutrients=nutrients, source_locator=label)
    return Configuration(label=label, option_slugs=(option,), is_standard=standard, facts=(fact,))


def item(regular: tuple[Configuration, ...], big: tuple[Configuration, ...]) -> MenuItem:
    filling = OptionGroup(
        slug="filling",
        name="Filling",
        min_select=1,
        max_select=1,
        options=(
            Option(slug="chicken", label="Chicken", action="select", is_default=True),
            Option(slug="beef", label="Beef", action="select"),
        ),
    )
    return MenuItem(
        slug="burrito",
        name="Burrito",
        category_slug="burritos",
        category_name="Burritos",
        variants=(
            Variant(slug="regular", size_label="Regular", is_default=True, groups=(filling,), configurations=regular),
            Variant(slug="big", size_label="Big", is_default=False, groups=(filling,), configurations=big),
        ),
    )  # fmt: skip


def test_one_bad_build_is_withheld_and_the_rest_is_kept() -> None:
    menu = item(
        regular=(build("Regular, chicken", "chicken", GOOD, standard=True),),
        big=(
            build("Big, chicken", "chicken", GOOD, standard=True),
            build("Big, beef", "beef", BAD),
        ),
    )
    result = without_failed_builds(menu, check_menu_item(menu))
    assert result.item is not None and result.withheld == 1
    assert [c.label for c in result.item.variants[1].configurations] == ["Big, chicken"]


def test_a_size_whose_standard_build_fails_is_withheld() -> None:
    menu = item(
        regular=(build("Regular, chicken", "chicken", GOOD, standard=True),),
        big=(build("Big, chicken", "chicken", BAD, standard=True),),
    )
    result = without_failed_builds(menu, check_menu_item(menu))
    assert result.item is not None
    assert [v.slug for v in result.item.variants] == ["regular"]


def test_losing_the_default_size_withholds_the_item() -> None:
    menu = item(
        regular=(build("Regular, chicken", "chicken", BAD, standard=True),),
        big=(build("Big, chicken", "chicken", GOOD, standard=True),),
    )
    assert without_failed_builds(menu, check_menu_item(menu)).item is None


def test_warnings_never_remove_anything() -> None:
    drift = Nutrients(energy_kj=3240, energy_kcal=740)  # 4% apart: a warning, not an error
    menu = item(
        regular=(build("Regular, chicken", "chicken", drift, standard=True),),
        big=(build("Big, chicken", "chicken", GOOD, standard=True),),
    )
    issues = check_menu_item(menu)
    assert [i.severity for i in issues] == ["warning"]
    assert without_failed_builds(menu, issues).item == menu
