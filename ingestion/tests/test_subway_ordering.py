from metrimunch_ingest.adapters.subway_ordering.mapping import map_variant
from metrimunch_ingest.adapters.subway_ordering.snapshot import MenuSnapshot
from metrimunch_ingest.ordering import Option, Variant


def _snapshot() -> MenuSnapshot:
    """One sub in the ordering site's shape: two sizes, and add-on prices per size."""
    return MenuSnapshot.model_validate(
        {
            "chain": "subway",
            "store": "Test St",
            "capturedAt": "2026-12-01T06:00:00Z",
            "sourceUrl": "https://order.example/en-au",
            "products": [
                {
                    "name": "Chicken Strips",
                    "path": "/en-au/order/sub/1",
                    "sizes": [
                        {"build": "1", "label": "Subway 6-Inch®", "price": 11.25},
                        {"build": "2", "label": "Subway Footlong®", "price": 16.25},
                    ],
                    "groups": {
                        "Bread": [{"name": "White Bread", "prices": {"1": 0, "2": 0}}],
                        "Extra": [
                            {"name": "Double Meat (Selected Meat only)", "prices": {"1": 3}},
                            {"name": "Double Meat (Selected Meat only)", "prices": {"2": 6}},
                            {"name": "Avocado", "prices": {"1": 1.5}},
                            {"name": "Double Cheese", "prices": {"1": 1}},
                        ],
                        "Vegetable": [{"name": "Lettuce", "prices": {"1": 0, "2": 0}}],
                        "Sauce": [{"name": "Mayonnaise", "prices": {"1": 0, "2": 0}}],
                    },
                }
            ],
        }
    )


def _option(group: str, slug: str, label: str, action: str, default: bool = False) -> Option:
    return Option(group=group, slug=slug, label=label, action=action, is_default=default)


SUB = Variant(
    "chicken-strips-sub",
    "6-inch",
    (
        _option("bread", "wheat", "Wheat Bread", "select", default=True),
        _option("bread", "white", "White Bread", "select"),
        _option("cheese", "no-cheddar", "No natural cheddar cheese", "remove"),
        _option("cheese", "add-mozzarella", "Mozzarella Cheese", "add"),
        _option("extra-protein", "extra-chicken-strips", "Extra chicken strips", "add"),
        _option("salad", "add-avocado", "Avocado", "add"),
        _option("salad", "add-onion", "Onion", "add"),
        _option("sauces", "no-mayo", "No mayonnaise", "remove"),
    ),
    name="Chicken Strips Sub",
)


def test_a_sub_is_priced_at_its_size_with_what_the_extras_cost() -> None:
    mapping = map_variant(_snapshot(), SUB)
    prices = {priced.path: priced.cents for priced in mapping.prices}

    assert prices == {
        "chicken-strips-sub/6-inch": 1125,
        "chicken-strips-sub/6-inch/bread/white": 0,
        "chicken-strips-sub/6-inch/cheese/no-cheddar": 0,
        # It comes with cheese, so another one is "Double Cheese".
        "chicken-strips-sub/6-inch/cheese/add-mozzarella": 100,
        "chicken-strips-sub/6-inch/extra-protein/extra-chicken-strips": 300,
        "chicken-strips-sub/6-inch/salad/add-avocado": 150,
        "chicken-strips-sub/6-inch/salad/add-onion": 0,
        "chicken-strips-sub/6-inch/sauces/no-mayo": 0,
    }
    assert mapping.unmatched == []


def test_an_item_the_ordering_site_does_not_sell_is_reported() -> None:
    mapping = map_variant(
        _snapshot(), Variant("turkey-on-rye-sub", "6-inch", name="Turkey on Rye Sub")
    )

    assert mapping.prices == []
    assert mapping.unmatched == ["turkey-on-rye-sub/6-inch: not on the ordering menu"]
