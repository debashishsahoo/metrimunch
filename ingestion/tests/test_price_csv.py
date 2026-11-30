from pathlib import Path

from metrimunch_ingest.prices import parse_price_rows

HEADER = (
    "vendor_slug,location_external_id,location_name,suburb,state,postcode,subject_kind,subject_path,"
    "channel,price_aud,is_promotion,promotion_label,observed_on,source_url,note\n"
)


def csv_file(tmp_path: Path, *rows: str) -> Path:
    path = tmp_path / "prices.csv"
    path.write_text(HEADER + "\n".join(rows) + "\n", encoding="utf-8")
    return path


def test_valid_rows_are_parsed_to_cents(tmp_path: Path) -> None:
    path = csv_file(
        tmp_path,
        "guzman-y-gomez,GYG-001,GYG Fitzroy,Fitzroy,vic,3065,menu_item_variant,bowl/regular,online_pickup,$16.90,no,,2026-11-30,,",
        "guzman-y-gomez,GYG-001,GYG Fitzroy,Fitzroy,VIC,3065,modifier_option,bowl/regular/extras/extra-grilled-chicken,online_pickup,4.5,yes,Lunch deal,2026-11-30,,",
    )  # fmt: skip
    rows, errors = parse_price_rows(path)
    assert errors == []
    assert [(r.price_cents, r.is_promotion) for _, r, _ in rows] == [(1690, False), (450, True)]
    assert rows[1][1].promotion_label == "Lunch deal"


def test_bad_rows_are_rejected_with_their_line_numbers(tmp_path: Path) -> None:
    path = csv_file(
        tmp_path,
        "gyg,S1,,,,,menu_item_variant,bowl/regular,online_pickup,16.905,no,,2026-11-30,,",
        "gyg,S1,,,,,menu_item_variant,bowl/regular,teleport,16.90,no,,2026-11-30,,",
        "gyg,S1,,,,,menu_item_variant,bowl/regular,online_pickup,0,no,,2026-11-30,,",
        "gyg,S1,,,,,menu_item_variant,bowl/regular,online_pickup,abc,no,,2026-11-30,,",
        "gyg,S1,,,,,menu_item_variant,bowl/regular,online_pickup,16.90,no,,30/11/2026,,",
    )
    rows, errors = parse_price_rows(path)
    assert rows == []
    assert [error.split(":")[0] for error in errors] == [
        "line 2",
        "line 3",
        "line 4",
        "line 5",
        "line 6",
    ]
    assert "more than two decimal places" in errors[0]
