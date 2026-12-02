from metrimunch_ingest.adapters.grilld.adapter import build
from metrimunch_ingest.adapters.grilld.snapshot import GrilldSnapshot


def _table(kj: str, protein: str) -> list[list[str]]:
    return [
        ["", "Ave. qty (per serve)", "% Daily intake (per serve)", "Ave. qty per 100g"],
        ["Energy", kj, "29%", "996kJ"],
        ["Protein", protein, "56%", "11.1g"],
        ["Total fat", "33.3g", "48%", "13.1g"],
        ["Sodium", "861mg", "37%", "339mg"],
    ]


SNAPSHOT = GrilldSnapshot.model_validate(
    {
        "chain": "grilld",
        "store": "Grill'd Test St",
        "storeId": 1,
        "address": "1 Test St, Melbourne, VIC, 3000",
        "capturedAt": "2026-12-01T06:00:00Z",
        "sourceUrl": "https://ordering.example",
        "items": [
            {
                "id": 100,
                "title": "Simply Grill'd",
                "category": "Beef",
                "priceInCents": 1490,
                "kilojoules": 2530,
                "detail": {
                    "choices": [
                        {
                            "title": "Choose Your Bun",
                            "items": [
                                {
                                    "id": 1,
                                    "title": "Panini",
                                    "priceInCents": 0,
                                    "kilojoules": 2530,
                                    "table": _table("2530kJ", "28.1g"),
                                },
                                {
                                    "id": 2,
                                    "title": "SuperBun",
                                    "priceInCents": 150,
                                    "kilojoules": 2600,
                                    "table": _table("2600kJ", "40.2g"),
                                },
                            ],
                        }
                    ],
                    "extras": [{"id": 3, "title": "Tasty Cheese", "priceInCents": 200}],
                    "subtractions": [{"id": 4, "title": "No Cos Lettuce", "priceInCents": 0}],
                },
            },
            {
                "id": 200,
                "title": "Famous Grill'd Chips - Large",
                "category": "Chips",
                "priceInCents": 950,
                "table": _table("3700kJ", "11g"),
            },
            {"id": 300, "title": "Pepsi Max 600ml", "category": "Drinks", "priceInCents": 490},
        ],
    }
)


def test_each_bun_is_a_published_build_and_changes_carry_their_price() -> None:
    built = build(SNAPSHOT)
    burger = built.items["simply-grilld"]
    (variant,) = burger.variants
    builds = {c.label: c for c in variant.configurations}

    assert builds["Simply Grill'd, Panini"].is_standard
    panini = builds["Simply Grill'd, Panini"].facts[0]
    assert panini.nutrients.energy_kj == 2530 and panini.nutrients.protein_g == 28.1
    assert panini.nutrients.energy_kcal == round(2530 / 4.184, 1) and panini.energy_kcal_is_derived
    prices = {p.path: p.cents for p in built.prices.prices}
    assert prices == {
        "simply-grilld/regular": 1490,
        "simply-grilld/regular/choose-your-bun/superbun": 150,
        "simply-grilld/regular/add/add-tasty-cheese": 200,
        "simply-grilld/regular/leave-out/no-cos-lettuce": 0,
        "famous-grilld-chips/large": 950,
    }


def test_sizes_merge_and_items_without_nutrition_are_left_out() -> None:
    built = build(SNAPSHOT)

    assert [v.slug for v in built.items["famous-grilld-chips"].variants] == ["large"]
    assert "pepsi-max-600ml" not in built.items
    assert [i.code for i in built.issues] == ["no_nutrition"]
