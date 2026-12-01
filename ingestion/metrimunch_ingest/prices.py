"""Imports manually collected prices from a CSV file.

Restaurants in the current catalog don't allow automated collection, so
prices are recorded by a person who saw them in a named store or on the
official ordering site, with the date. Each CSV row becomes a price
observation labelled "manually collected"; unchanged prices extend the
existing period instead of adding rows.

Columns (header required):
    vendor_slug, location_external_id, location_name, suburb, state, postcode,
    subject_kind, subject_path, channel, price_aud, is_promotion, promotion_label,
    observed_on, source_url, note

subject_path examples:
    menu_item_variant   bowl/regular
    modifier_option     bowl/regular/extras/extra-grilled-chicken
    product_variant     chobani-fit-vanilla-170g
"""

from __future__ import annotations

import csv
from dataclasses import dataclass, field
from datetime import datetime, time
from decimal import Decimal, InvalidOperation
from pathlib import Path
from typing import Literal
from zoneinfo import ZoneInfo

import psycopg
from pydantic import ValidationError

from metrimunch_ingest.adapters.base import sha256_of
from metrimunch_ingest.load import runs, staging
from metrimunch_ingest.models import DocumentInfo, PriceRow
from metrimunch_ingest.sources import MANUAL_PRICES, SourceDefinition
from metrimunch_ingest.validate.nutrition_rules import Issue

Connection = psycopg.Connection[dict[str, object]]
SYDNEY = ZoneInfo("Australia/Sydney")
MAX_PRICE_CENTS = 50_000
SUSPICIOUS_CHANGE = 0.40


@dataclass
class ImportResult:
    recorded: int = 0
    errors: list[str] = field(default_factory=list)


def parse_price_rows(path: Path) -> tuple[list[tuple[int, PriceRow, dict[str, str]]], list[str]]:
    """Reads and type-checks every row. Returns valid rows (with line numbers) and error messages."""
    rows: list[tuple[int, PriceRow, dict[str, str]]] = []
    errors: list[str] = []
    with path.open(newline="", encoding="utf-8-sig") as file:
        for line_number, raw in enumerate(csv.DictReader(file), start=2):
            try:
                cents = _dollars_to_cents(raw.get("price_aud", ""))
                row = PriceRow(
                    vendor_slug=raw["vendor_slug"].strip(),
                    location_external_id=raw["location_external_id"].strip(),
                    subject_kind=raw["subject_kind"].strip(),  # type: ignore[arg-type]
                    subject_path=raw["subject_path"].strip(),
                    channel=raw["channel"].strip(),  # type: ignore[arg-type]
                    price_cents=cents,
                    is_promotion=raw.get("is_promotion", "").strip().lower()
                    in {"yes", "true", "1"},
                    promotion_label=raw.get("promotion_label", "").strip() or None,
                    observed_on=raw["observed_on"].strip(),  # type: ignore[arg-type]
                    source_url=raw.get("source_url", "").strip() or None,
                    note=raw.get("note", "").strip() or None,
                )
            except (KeyError, ValueError, ValidationError) as error:
                errors.append(f"line {line_number}: {_short(error)}")
                continue
            # An option can cost nothing extra; an item or product always costs something.
            lowest = 0 if row.subject_kind == "modifier_option" else 1
            if not lowest <= row.price_cents <= MAX_PRICE_CENTS:
                errors.append(
                    f"line {line_number}: price {row.price_cents / 100:.2f} is outside "
                    f"${lowest / 100:.2f}–$500"
                )
                continue
            rows.append((line_number, row, raw))
    return rows, errors


def import_price_csv(
    database_url: str, path: Path, source: SourceDefinition = MANUAL_PRICES
) -> ImportResult:
    rows, parse_errors = parse_price_rows(path)
    document = DocumentInfo(
        url=None,
        title=f"Price sheet {path.name}",
        effective_date=None,
        sha256=sha256_of(path),
        page_count=None,
    )
    observations = [
        Observation(f"line {line_number}", row, _location_from_csv(row, raw))
        for line_number, row, raw in rows
    ]
    # Prices read off the seller's own site are its official prices, however they were copied.
    verification: Verification = (
        "official"
        if source.source_type in ("official_ordering", "retailer_listing")
        else "manually_collected"
    )
    result = record_prices(database_url, source, document, observations, verification)
    result.errors[:0] = parse_errors
    return result


@dataclass(frozen=True)
class StoreLocation:
    """The store (or online channel's store) a price was seen at."""

    external_id: str
    name: str
    suburb: str | None = None
    state: str | None = None
    postcode: str | None = None


@dataclass(frozen=True)
class Observation:
    """One price to record. `label` says where it came from, for error messages."""

    label: str
    row: PriceRow
    location: StoreLocation


Verification = Literal["official", "manually_collected"]


def record_prices(
    database_url: str,
    source: SourceDefinition,
    document: DocumentInfo,
    observations: list[Observation],
    verification: Verification,
) -> ImportResult:
    """Records each price in one run. A rejected row is reported without undoing the rest."""
    result = ImportResult()
    with runs.connect(database_url) as conn:
        source_id, _ = runs.register_source(conn, source)
        run_id = runs.start_run(conn, source_id, "manual", "cli")
        conn.commit()
        context = runs.RunContext(run_id=run_id, source_id=source_id, vendor_id=None)
        try:
            context.document_id, _ = runs.register_document(conn, source_id, document)
            with conn.transaction():
                for observation in observations:
                    context.counts.checked += 1
                    try:
                        # A savepoint per row: one bad row is rejected without undoing the rest.
                        with conn.transaction():
                            _record(conn, context, observation, verification)
                        result.recorded += 1
                    except (LookupError, psycopg.errors.IntegrityError) as error:
                        result.errors.append(f"{observation.label}: {_short(error)}")
                        context.counts.rejected += 1
                for message in result.errors:
                    staging.record_issue(
                        conn, run_id, Issue("price_row_rejected", "error", message)
                    )
                runs.make_current(conn, source_id, context.document_id)
                runs.finish_run(conn, context, "succeeded")
            conn.commit()
        except Exception as error:
            conn.rollback()
            runs.forget_rolled_back_document(conn, context)
            runs.finish_run(conn, context, "failed", error=f"{type(error).__name__}: {error}")
            conn.commit()
            raise
    return result


def _location_from_csv(row: PriceRow, raw: dict[str, str]) -> StoreLocation:
    return StoreLocation(
        external_id=row.location_external_id,
        name=raw.get("location_name", "").strip() or row.location_external_id,
        suburb=raw.get("suburb", "").strip() or None,
        state=raw.get("state", "").strip().upper() or None,
        postcode=raw.get("postcode", "").strip() or None,
    )


def _record(
    conn: Connection,
    context: runs.RunContext,
    observation: Observation,
    verification: Verification,
) -> None:
    row = observation.row
    vendor = conn.execute(
        "select id from public.vendors where slug = %s", (row.vendor_slug,)
    ).fetchone()
    if vendor is None:
        raise LookupError(f"unknown vendor '{row.vendor_slug}'")
    location_id = _location(conn, str(vendor["id"]), observation.location)
    column, subject_id = _resolve_subject(conn, str(vendor["id"]), row)

    previous = conn.execute(
        """select price_cents from public.current_prices
           where subject_id = %s and vendor_id = %s and vendor_location_id is not distinct from %s
             and channel = %s""",
        (subject_id, vendor["id"], location_id, row.channel),
    ).fetchone()
    if previous is not None and previous["price_cents"]:
        change = abs(row.price_cents - int(previous["price_cents"])) / int(previous["price_cents"])  # type: ignore[call-overload]
        if change > SUSPICIOUS_CHANGE:
            staging.record_issue(
                conn,
                context.run_id,
                Issue(
                    "price_jump",
                    "warning",
                    "Price changed by more than 40%; check it was entered correctly.",
                    {
                        "subject": row.subject_path,
                        "previous_cents": int(previous["price_cents"]),  # type: ignore[call-overload]
                        "new_cents": row.price_cents,
                    },
                ),
            )

    seen_at = datetime.combine(row.observed_on, time(12), tzinfo=SYDNEY)
    result = conn.execute(
        """select public.record_price_observation(%s, %s, %s, %s, %s, %s, %s, %s, %s,
                                                 %s::public.verification_status, %s, %s) as id""",
        (
            column,
            subject_id,
            vendor["id"],
            location_id,
            row.channel,
            row.price_cents,
            row.is_promotion,
            row.promotion_label,
            context.document_id,
            verification,
            seen_at,
            context.run_id,
        ),
    ).fetchone()
    assert result is not None


def _location(conn: Connection, vendor_id: str, location: StoreLocation) -> str:
    found = conn.execute(
        """insert into public.vendor_locations (vendor_id, external_store_id, name, suburb, state, postcode)
           values (%s, %s, %s, %s, %s, %s)
           on conflict (vendor_id, external_store_id) do update set name = excluded.name,
             suburb = excluded.suburb, state = excluded.state, postcode = excluded.postcode
           returning id""",
        (
            vendor_id,
            location.external_id,
            location.name,
            location.suburb,
            location.state,
            location.postcode,
        ),
    ).fetchone()
    assert found is not None
    return str(found["id"])


def _resolve_subject(conn: Connection, vendor_id: str, row: PriceRow) -> tuple[str, str]:
    parts = row.subject_path.split("/")
    if row.subject_kind == "product_variant" and len(parts) == 1:
        found = conn.execute(
            "select id from public.product_variants where slug = %s", (parts[0],)
        ).fetchone()
        column = "product_variant_id"
    elif row.subject_kind == "menu_item_variant" and len(parts) == 2:
        found = conn.execute(
            """select v.id from public.menu_item_variants v join public.menu_items i on i.id = v.menu_item_id
               where i.vendor_id = %s and i.slug = %s and v.slug = %s""",
            (vendor_id, parts[0], parts[1]),
        ).fetchone()
        column = "menu_item_variant_id"
    elif row.subject_kind == "modifier_option" and len(parts) == 4:
        found = conn.execute(
            """select o.id from public.modifier_options o
               join public.modifier_groups g on g.id = o.group_id
               join public.menu_item_variants v on v.id = g.variant_id
               join public.menu_items i on i.id = v.menu_item_id
               where i.vendor_id = %s and i.slug = %s and v.slug = %s and g.slug = %s and o.slug = %s""",
            (vendor_id, *parts),
        ).fetchone()
        column = "modifier_option_id"
    else:
        raise LookupError(f"'{row.subject_path}' isn't a valid path for {row.subject_kind}")
    if found is None:
        raise LookupError(f"no {row.subject_kind} at '{row.subject_path}'")
    return column, str(found["id"])


def _dollars_to_cents(text: str) -> int:
    try:
        amount = Decimal(text.strip().lstrip("$"))
    except InvalidOperation as error:
        raise ValueError(f"price '{text}' isn't a number") from error
    if amount != amount.quantize(Decimal("0.01")):
        raise ValueError(f"price '{text}' has more than two decimal places")
    return int(amount * 100)


def _short(error: Exception) -> str:
    if isinstance(error, ValidationError):
        first = error.errors()[0]
        return f"{'.'.join(str(p) for p in first['loc'])}: {first['msg']}"
    if isinstance(error, KeyError):
        return f"missing column {error}"
    if isinstance(error, psycopg.errors.IntegrityError):
        return (
            f"rejected by the database ({error.diag.constraint_name or error.diag.message_primary})"
        )
    return str(error)
