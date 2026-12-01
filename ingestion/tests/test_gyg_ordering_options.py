import pytest

from metrimunch_ingest.adapters.gyg.ordering_options import add_ordering_options
from metrimunch_ingest.adapters.gyg_ordering.snapshot import MenuSnapshot
from metrimunch_ingest.models import (
    Configuration,
    MenuItem,
    Nutrients,
    NutritionFact,
    Option,
    OptionGroup,
    Variant,
)


def _published(slug: str, size: str, nutrients: Nutrients) -> MenuItem:
    """A side as the guide publishes it: the profile a portion's make-up is scaled from."""
    fact = NutritionFact(basis="per_serving", nutrients=nutrients, source_locator="guide")
    return MenuItem(
        slug=slug,
        name=slug.replace("-", " ").title(),
        category_slug="sides",
        category_name="Sides",
        variants=(
            Variant(
                slug=size,
                size_label=size,
                is_default=True,
                configurations=(
                    Configuration(
                        label="As standard", option_slugs=(), is_standard=True, facts=(fact,)
                    ),
                ),
            ),
        ),
    )


RICE = Nutrients(
    energy_kj=1310,
    energy_kcal=313,
    protein_g=7,
    fat_total_g=3.5,
    fat_saturated_g=0.5,
    carbohydrate_g=62.6,
    sugars_g=0.5,
    fibre_g=1,
    sodium_mg=600,
)

BOWL = MenuItem(
    slug="bowl",
    name="Burrito Bowl",
    category_slug="bowls",
    category_name="Bowls",
    variants=(
        Variant(
            slug="regular",
            size_label="Regular",
            is_default=True,
            groups=(
                OptionGroup(
                    slug="filling",
                    name="Filling",
                    min_select=1,
                    max_select=1,
                    options=(
                        Option(
                            slug="grilled-chicken",
                            label="Grilled Chicken",
                            action="select",
                            is_default=True,
                        ),
                    ),
                ),
                OptionGroup(
                    slug="heat",
                    name="Heat",
                    min_select=1,
                    max_select=1,
                    options=(Option(slug="mild", label="Mild", action="select", is_default=True),),
                ),
            ),
        ),
    ),
)

SNAPSHOT = MenuSnapshot.model_validate(
    {
        "chain": "guzman-y-gomez",
        "store": "Test",
        "storeId": 1,
        "menu": "Main-Menu",
        "capturedAt": "2026-12-01T06:00:00Z",
        "sourceUrl": "https://order.example",
        "sections": [
            {
                "title": "Mains",
                "categories": [
                    {
                        "name": "Bowls",
                        "products": [
                            {
                                "id": 1,
                                "name": "Chicken Bowl (Mild)",
                                "price": 14.7,
                                "removeModifier": [10, 11],
                                "extraModifier": [10],
                                "addModifier": [12, 13, 14],
                            }
                        ],
                        "modifiers": [
                            {"id": 10, "name": "White Rice", "price": 1.1, "kJ": 1002},
                            {"id": 11, "name": "Cheese", "price": 1, "kJ": 504},
                            {"id": 12, "name": "Fresh Coriander", "price": 0, "kJ": 2},
                            {"id": 13, "name": "Swap Rice for Cos Lettuce", "price": 0, "kJ": None},
                            {"id": 14, "name": "Cos Lettuce", "price": 0.6, "kJ": 16},
                        ],
                        "tagMapper": {"Filling:Grilled Chicken;Spice Level:Mild;": 1},
                    }
                ],
            }
        ],
    }
)


def _groups() -> dict[str, OptionGroup]:
    items, _ = add_ordering_options([BOWL, _published("white-rice", "regular", RICE)], SNAPSHOT)
    return {g.slug: g for g in items[0].variants[0].groups}


def test_every_change_the_ordering_site_offers_is_added() -> None:
    groups = _groups()

    assert [o.label for o in groups["leave-out"].options] == ["No white rice", "No cheese"]
    assert [o.label for o in groups["extra-serve"].options] == ["Extra white rice"]
    assert [o.label for o in groups["add-ons"].options] == ["Fresh Coriander", "Cos Lettuce"]
    assert [o.label for o in groups["swaps"].options] == ["Swap White Rice for Cos Lettuce"]


def test_a_portion_is_its_ordering_energy_with_the_guides_make_up() -> None:
    no_rice = _groups()["leave-out"].options[0]

    assert no_rice.delta is not None
    assert no_rice.delta.verification_status == "estimated"
    assert no_rice.delta.nutrients.energy_kj == pytest.approx(-1002)
    assert no_rice.delta.nutrients.carbohydrate_g == pytest.approx(-62.6 * 1002 / 1310, abs=0.01)
    assert "White Rice" in no_rice.delta.derivation["method"]  # type: ignore[index]
