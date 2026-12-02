from metrimunch_ingest.adapters.zambrero.ordering import _placement, _row_price, map_item
from metrimunch_ingest.ordering import Option, Variant


def test_app_names_map_to_our_items_and_sizes() -> None:
    assert _placement("Big Classic Bowl") == ("classic-bowl", "big")
    assert _placement("Small Cali Burrito") == ("cali-burrito", "small")
    assert _placement("Toasted Burrito") == ("toasted-burrito", "regular")
    assert _placement("Quesadilla Stack") == ("quesadilla", "regular")
    assert _placement("Kids Nachos") == ("kids-nachos", "standard")


def test_extra_rows_are_read_from_the_dialog_text() -> None:
    text = "PROTEINS | Grilled Chicken | EXTRA CHEESE | +$1.00 | EXTRA SELECTION | +$4.50"
    assert _row_price(text, "EXTRA CHEESE") == 1.0
    assert _row_price(text, "EXTRA SELECTION") == 4.5
    assert _row_price(text, "EXTRA SOUR CREAM") is None


def test_an_item_is_priced_with_its_add_ons_and_free_changes() -> None:
    variant = Variant(
        "classic-bowl",
        "regular",
        (
            Option("filling", "grilled-chicken", "Grilled chicken", "select", True),
            Option("filling", "pulled-pork", "Pulled pork", "select", False),
            Option("leave-out", "no-rice", "No rice", "remove", False),
            Option("add", "add-guacamole", "Guacamole", "add", False),
            Option("add", "extra-cheese", "Extra cheese", "add", False),
            Option("add", "add-pickled-red-onion", "Pickled red onion", "add", False),
        ),
    )
    dialog = {
        "total": "$14.50- Add",
        "options": [["Toppings", "Guacamole", "+$2.50"]],
        "text": "CHEESE | EXTRA CHEESE | +$1.00",
    }

    mapping = map_item(variant, dialog)

    prices = {p.path: p.cents for p in mapping.prices}
    assert prices == {
        "classic-bowl/regular": 1450,
        "classic-bowl/regular/filling/pulled-pork": 0,
        "classic-bowl/regular/leave-out/no-rice": 0,
        "classic-bowl/regular/add/add-guacamole": 250,
        "classic-bowl/regular/add/extra-cheese": 100,
    }
    assert mapping.unmatched == [
        "classic-bowl/regular/add/add-pickled-red-onion: not in this item's dialog"
    ]
