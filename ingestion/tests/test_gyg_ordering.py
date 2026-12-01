from metrimunch_ingest.adapters.gyg_ordering.mapping import map_variant
from metrimunch_ingest.adapters.gyg_ordering.snapshot import MenuSnapshot
from metrimunch_ingest.ordering import Option, Variant


def _snapshot() -> MenuSnapshot:
    """A small menu in the ordering site's shape: one bowl category and one standalone side."""
    return MenuSnapshot.model_validate(
        {
            "chain": "guzman-y-gomez",
            "store": "Test Store",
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
                                    "name": "Chicken (Mild)",
                                    "price": 14.7,
                                    "addFilling": [12],
                                },
                                {"id": 2, "name": "Chicken (Spicy)", "price": 14.7},
                                {"id": 3, "name": "Brisket (Mild)", "price": 16.2},
                            ],
                            "modifiers": [
                                {"id": 11, "name": "Grilled Chicken", "price": 3.6},
                                {"id": 12, "name": "Shredded Beef Brisket", "price": 5.1},
                                {"id": 13, "name": "Shredded Beef Brisket", "price": 4.2},
                                {"id": 14, "name": "Queso", "price": 2.3},
                                {"id": 15, "name": "Swap Rice for Brown Rice", "price": 0},
                            ],
                            "tagMapper": {
                                "Filling:Grilled Chicken;Spice Level:Mild;": 1,
                                "Filling:Grilled Chicken;Spice Level:Spicy;": 2,
                                "Filling:Shredded Beef Brisket;Spice Level:Mild;": 3,
                            },
                        }
                    ],
                },
                {"title": "Sides", "products": [{"id": 9, "name": "Corn Chips", "price": 4.1}]},
            ],
        }
    )


def _option(
    group: str, slug: str, label: str, action: str = "select", default: bool = False
) -> Option:
    return Option(group=group, slug=slug, label=label, action=action, is_default=default)


BOWL = Variant(
    "bowl",
    "regular",
    (
        _option("filling", "grilled-chicken", "Grilled Chicken", default=True),
        _option("filling", "shredded-beef-brisket", "Shredded Beef Brisket"),
        _option("filling", "pulled-pork", "Pulled Pork"),
        _option("heat", "mild", "Mild", default=True),
        _option("heat", "spicy", "Spicy"),
        _option("extras", "extra-grilled-chicken", "Extra Grilled Chicken", "add"),
        _option("extras", "extra-shredded-beef-brisket", "Extra Shredded Beef Brisket", "add"),
        _option("extras", "extra-queso-mild", "Queso (Mild)", "add"),
        _option("extras", "extra-spicy-sauce", "Spicy Sauce", "add"),
        _option(
            "swaps", "swap-white-rice-for-brown-rice", "Swap White Rice for Brown Rice", "swap"
        ),
    ),
)


def test_a_bowl_is_priced_from_its_standard_build_and_each_change() -> None:
    mapping = map_variant(_snapshot(), BOWL)
    prices = {priced.path: priced.cents for priced in mapping.prices}

    assert prices == {
        "bowl/regular": 1470,
        "bowl/regular/filling/shredded-beef-brisket": 150,
        "bowl/regular/heat/spicy": 0,
        "bowl/regular/extras/extra-grilled-chicken": 360,
        # Two brisket add-ons exist; the one offered on the standard build wins.
        "bowl/regular/extras/extra-shredded-beef-brisket": 510,
        "bowl/regular/extras/extra-queso-mild": 230,
        "bowl/regular/swaps/swap-white-rice-for-brown-rice": 0,
    }


def test_anything_without_a_clear_counterpart_is_reported_not_guessed() -> None:
    mapping = map_variant(_snapshot(), BOWL)

    assert any("filling/pulled-pork" in line for line in mapping.unmatched)
    assert any("extra-spicy-sauce" in line for line in mapping.unmatched)


def test_standalone_sides_and_unknown_items() -> None:
    chips = map_variant(_snapshot(), Variant("corn-chips", "regular"))
    unknown = map_variant(_snapshot(), Variant("mystery-item", "regular"))

    assert [(p.path, p.cents) for p in chips.prices] == [("corn-chips/regular", 410)]
    assert unknown.prices == []
    assert unknown.unmatched == ["mystery-item/regular: not on the ordering menu"]
