from metrimunch_ingest.models import (
    Configuration,
    MenuItem,
    Nutrients,
    NutritionFact,
    Option,
    OptionGroup,
    Variant,
)
from metrimunch_ingest.validate.menu_rules import check_menu_item


def serving(**values: float) -> NutritionFact:
    return NutritionFact(basis="per_serving", nutrients=Nutrients(**values), source_locator="test")


def per_100g(**values: float) -> NutritionFact:
    return NutritionFact(basis="per_100g", nutrients=Nutrients(**values), source_locator="test")


FILLING = OptionGroup(
    slug="filling",
    name="Filling",
    min_select=1,
    max_select=1,
    options=(
        Option(slug="chicken", label="Chicken", action="select", is_default=True),
        Option(slug="beef", label="Beef", action="select"),
    ),
)


def bowl(
    *,
    groups: tuple[OptionGroup, ...] = (FILLING,),
    configs: tuple[Configuration, ...] | None = None,
) -> MenuItem:
    standard = Configuration(
        label="Bowl, chicken",
        option_slugs=("chicken",),
        is_standard=True,
        facts=(serving(energy_kj=2760, energy_kcal=659, protein_g=43.8),),
    )
    return MenuItem(
        slug="bowl",
        name="Bowl",
        category_slug="bowls",
        category_name="Bowls",
        variants=(
            Variant(
                slug="regular",
                size_label="Regular",
                is_default=True,
                groups=groups,
                configurations=configs if configs is not None else (standard,),
            ),
        ),
    )


def codes(item: MenuItem) -> list[str]:
    return [issue.code for issue in check_menu_item(item)]


def test_a_well_formed_item_has_no_issues() -> None:
    assert codes(bowl()) == []


def test_each_size_needs_exactly_one_standard_build() -> None:
    assert codes(bowl(configs=())) == ["standard_build"]


def test_choose_one_groups_need_a_default() -> None:
    no_default = OptionGroup(
        slug="filling",
        name="Filling",
        min_select=1,
        max_select=1,
        options=(Option(slug="chicken", label="Chicken", action="select"),),
    )
    assert "group_default" in codes(bowl(groups=(no_default,)))


def test_builds_must_use_real_options() -> None:
    ghost = Configuration(
        label="Bowl, tofu",
        option_slugs=("tofu",),
        is_standard=True,
        facts=(serving(energy_kj=2000, energy_kcal=478),),
    )
    assert codes(bowl(configs=(ghost,))) == ["unknown_option"]


def test_fact_issues_are_reported_with_their_location() -> None:
    bad = Configuration(
        label="Bowl, chicken",
        option_slugs=("chicken",),
        is_standard=True,
        facts=(serving(energy_kj=2760, energy_kcal=400),),
    )
    issues = check_menu_item(bowl(configs=(bad,)))
    assert issues[0].code == "energy_units_disagree"
    assert issues[0].details["variant"] == "bowl/regular"
    assert issues[0].details["at"] == "Bowl, chicken"


def test_inconsistent_serve_weights_are_flagged() -> None:
    # Energy implies a 500 g serve; protein implies 300 g. One value is in the wrong column.
    mixed = Configuration(
        label="Bowl, chicken",
        option_slugs=("chicken",),
        is_standard=True,
        facts=(serving(energy_kj=3000, protein_g=30), per_100g(energy_kj=600, protein_g=10)),
    )
    assert codes(bowl(configs=(mixed,))) == ["serving_inconsistent"]
