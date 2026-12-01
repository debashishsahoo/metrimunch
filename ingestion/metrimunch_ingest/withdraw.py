"""Taking a source's data out of the app quickly, for example if its owner asks.

Nothing is deleted: the source's menu items or products are marked
discontinued (the app only shows active ones), its schedule is paused so the
daily sync leaves it alone, and the reason is recorded on the schedule. The
history stays for audit, and running the ingest again by hand restores it.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date

from metrimunch_ingest.load.runs import connect


class UnknownSourceError(Exception):
    """No source has that slug."""


@dataclass(frozen=True)
class Withdrawal:
    menu_items: int
    products: int


def withdraw_source(database_url: str, slug: str, reason: str, today: date) -> Withdrawal:
    with connect(database_url) as conn:
        source = conn.execute(
            "select id, vendor_id from public.sources where slug = %s", (slug,)
        ).fetchone()
        if source is None:
            raise UnknownSourceError(f"No source called {slug!r}.")

        menu_items = 0
        if source["vendor_id"] is not None:
            menu_items = conn.execute(
                """update public.menu_items set status = 'discontinued'
                   where vendor_id = %s and status = 'active'""",
                (source["vendor_id"],),
            ).rowcount
        # Products whose figures come from this source (Open Food Facts, say).
        products = conn.execute(
            """update public.products set status = 'discontinued'
               where status = 'active' and id in (
                 select n.product_id from public.nutrition_profiles n
                 join public.source_documents d on d.id = n.source_document_id
                 where d.source_id = %s and n.product_id is not null)""",
            (source["id"],),
        ).rowcount
        conn.execute(
            """update public.sync_schedules set enabled = false, notes = %s
               where source_id = %s""",
            (f"Withdrawn on {today.isoformat()}: {reason}", source["id"]),
        )
    return Withdrawal(menu_items=menu_items, products=products)
