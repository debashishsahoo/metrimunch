from metrimunch_ingest.adapters.zambrero.changes import ZambreroChanges
from metrimunch_ingest.adapters.zambrero.sauces import SauceTable, Serve
from metrimunch_ingest.models import Nutrients


def _serve(kj: float) -> Serve:
    return Serve(Nutrients(energy_kj=kj, energy_kcal=kj / 4.184, protein_g=0.2), "guide")


TABLE = SauceTable(
    sauces={"Chipotle": {"small": _serve(206), "regular": _serve(412)}},
    guacamole={"taco": _serve(196), "other": _serve(353)},
)


def test_a_classic_bowl_offers_sauce_leave_out_and_add() -> None:
    groups = {g.slug: g for g in ZambreroChanges(TABLE).groups("classic-bowl", "Regular", True)}

    sauce = groups["sauce"].options
    assert [o.label for o in sauce] == ["No sauce", "Chipotle"]
    assert sauce[0].is_default and sauce[1].delta is not None
    assert sauce[1].delta.nutrients.energy_kj == 412
    assert [o.label for o in groups["leave-out"].options] == [
        "No rice",
        "No beans",
        "No cheese",
        "No lettuce",
        "No sour cream",
        "No salsa",
        "No jalapeños",
    ]
    no_rice = groups["leave-out"].options[0].delta
    assert no_rice is not None and no_rice.verification_status == "estimated"
    assert [o.label for o in groups["add"].options] == [
        "Guacamole",
        "Extra cheese",
        "Extra sour cream",
        "Extra protein",
        "Kale slaw",
        "Fire roasted capsicum & onion",
        "Signature salsa",
        "Pickled red onion",
    ]


def test_small_items_use_the_smaller_serves_and_guacamole_is_official() -> None:
    groups = {g.slug: g for g in ZambreroChanges(TABLE).groups("signature-bowl", "Small", True)}

    assert groups["sauce"].options[1].delta.nutrients.energy_kj == 206  # type: ignore[union-attr]
    no_guac = next(o for o in groups["leave-out"].options if o.slug == "no-guacamole")
    assert no_guac.delta is not None and no_guac.delta.nutrients.energy_kj == -353
    assert no_guac.delta.verification_status == "official_derived"
    assert groups["add"].options[0].label == "Extra guacamole"


def test_price_only_add_ons_follow_what_the_app_offers() -> None:
    def add_ons(item: str, size: str) -> list[str]:
        groups = {g.slug: g for g in ZambreroChanges(TABLE).groups(item, size, True)}
        return [o.label for o in groups["add"].options if o.delta is None]

    assert "Extra protein" in add_ons("classic-bowl", "Regular")
    assert "Extra protein" not in add_ons("classic-bowl", "Big")
    assert "Kale slaw" not in add_ons("signature-bowl", "Regular")
    assert "Fire roasted capsicum & onion" not in add_ons("quesadilla", "Regular")
