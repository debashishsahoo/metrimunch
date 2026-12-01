"""Mapping Open Food Facts records, and the client's manners, without the network."""

from __future__ import annotations

import io
import urllib.error
import urllib.request
from typing import Any

import pytest

from metrimunch_ingest.adapters.open_food_facts.client import OpenFoodFactsClient, user_agent
from metrimunch_ingest.adapters.open_food_facts.mapping import (
    UnusableProductError,
    map_product,
    parse_pack,
    tidy_brand,
    tidy_name,
)
from metrimunch_ingest.retry import AccessRefusedError


def yoghurt(**overrides: Any) -> dict[str, Any]:
    """A made-up product in Open Food Facts' shape."""
    product: dict[str, Any] = {
        "code": "9300000000017",
        "product_name": "Greek Style Yoghurt",
        "brands": "Test Dairy, Test Group",
        "quantity": "4 x 160 g",
        "serving_size": "160 g",
        "serving_quantity": 160,
        "nutrition_data_per": "100g",
        "nutriments": {
            "energy-kj_100g": 290,
            "energy-kcal_100g": 69,
            "proteins_100g": 9.4,
            "carbohydrates_100g": 5.3,
            "sugars_100g": 4.1,
            "fat_100g": 0.2,
            "saturated-fat_100g": 0.1,
            "sodium_100g": 0.045,
        },
    }
    product.update(overrides)
    return product


@pytest.mark.parametrize(
    ("text", "units", "amount", "unit"),
    [
        ("170 g", 1, 170, "g"),
        ("4 x 160 g", 4, 160, "g"),
        ("6 × 375 ml", 6, 375, "ml"),
        ("1.5 L", 1, 1500, "ml"),
        ("400 g e", 1, 400, "g"),
        ("1 kg", 1, 1000, "g"),
        ("1 Litre", 1, 1000, "ml"),
        ("3 litres", 1, 3000, "ml"),
        ("1 Lt", 1, 1000, "ml"),
        ("500 grams", 1, 500, "g"),
        ("12x250ml", 12, 250, "ml"),
    ],
)
def test_reads_pack_sizes(text: str, units: int, amount: float, unit: str) -> None:
    pack = parse_pack(text)
    assert (pack.units_per_pack, pack.unit_quantity, pack.unit_measure) == (units, amount, unit)


def test_refuses_a_pack_size_it_cannot_read() -> None:
    with pytest.raises(UnusableProductError):
        parse_pack("family size")


def test_maps_a_product_as_third_party_data_in_label_units() -> None:
    record = map_product(yoghurt(), "high-protein-yoghurt")
    fact = record.facts[0]
    assert record.brand == "Test Dairy"
    assert record.pack.description == "4 × 160 g"
    assert (record.serving_quantity, record.serving_unit) == (160, "g")
    assert fact.basis == "per_100g"
    assert fact.verification_status == "third_party"
    # Open Food Facts stores sodium in grams.
    assert fact.nutrients.sodium_mg == 45
    assert fact.source_values["proteins_100g"] == "9.4"


def test_liquids_are_per_100_ml() -> None:
    record = map_product(yoghurt(quantity="1 L"), "milk")
    assert record.facts[0].basis == "per_100ml"


def test_food_without_energy_is_not_imported() -> None:
    with pytest.raises(UnusableProductError, match="energy"):
        map_product(yoghurt(nutriments={"proteins_100g": 9}), "yoghurt")


def test_beer_needs_an_abv_but_not_a_nutrition_panel() -> None:
    beer = yoghurt(quantity="375 ml", nutriments={"alcohol_100g": 4.6})
    record = map_product(beer, "beer")
    assert record.abv_percent == 4.6
    with pytest.raises(UnusableProductError, match="ABV"):
        map_product(yoghurt(quantity="375 ml", nutriments={}), "beer")


def test_the_fingerprint_ignores_fields_that_are_not_imported() -> None:
    a = map_product(yoghurt(), "yoghurt")
    b = map_product(yoghurt(last_modified_t=123), "yoghurt")
    c = map_product(yoghurt(quantity="500 g"), "yoghurt")
    assert a.content_hash == b.content_hash != c.content_hash


class FakeNetwork:
    def __init__(self, responses: list[Any]) -> None:
        self.responses = responses
        self.requests: list[urllib.request.Request] = []

    def __call__(self, request: urllib.request.Request) -> Any:
        self.requests.append(request)
        response = self.responses.pop(0)
        if isinstance(response, Exception):
            raise response
        return response


def http_error(code: int) -> urllib.error.HTTPError:
    return urllib.error.HTTPError("https://x", code, "error", {}, io.BytesIO())  # type: ignore[arg-type]


def test_client_waits_between_requests_and_names_itself() -> None:
    waits: list[float] = []
    network = FakeNetwork([{"status": 1, "product": yoghurt()}, {"status": 0}])
    client = OpenFoodFactsClient(fetch=network, sleep=waits.append, clock=lambda: 100.0)
    assert client.product("9300000000017") is not None
    assert client.product("9300000000024") is None
    assert waits == [4.5]
    assert network.requests[0].get_header("User-agent") == user_agent()
    assert "/api/v2/product/9300000000017.json" in network.requests[0].full_url


def test_client_stops_when_refused() -> None:
    client = OpenFoodFactsClient(fetch=FakeNetwork([http_error(429)]), sleep=lambda _: None)
    with pytest.raises(AccessRefusedError):
        client.product("9300000000017")


def test_client_treats_404_as_not_found() -> None:
    client = OpenFoodFactsClient(fetch=FakeNetwork([http_error(404)]), sleep=lambda _: None)
    assert client.product("9300000000017") is None


def test_tidies_tag_style_brands_and_shouted_names() -> None:
    assert tidy_brand("pure-blonde") == "Pure Blonde"
    assert tidy_brand("james-boag-s") == "James Boag's"
    assert tidy_brand("Chobani") == "Chobani"
    assert tidy_brand("PURE BLONDE") == "Pure Blonde"
    assert tidy_brand("BSC") == "BSC"
    assert tidy_name("PURE BLONDE ULTRA LOW CARB LAGER", "Pure Blonde") == "Ultra Low Carb Lager"
    assert tidy_name("Greek Yogurt", "Chobani") == "Greek Yogurt"
    # Short all-capitals names are often deliberate.
    assert tidy_name("XXXX", "Castlemaine") == "XXXX"
