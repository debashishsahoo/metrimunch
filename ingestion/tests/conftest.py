from __future__ import annotations

import os
import sys
import uuid
from collections.abc import Iterator
from pathlib import Path

import psycopg
import pytest
from psycopg.rows import dict_row

sys.path.insert(0, str(Path(__file__).parent))  # lets tests import the `layout` helper

LOCAL_DATABASE = "postgresql://postgres:postgres@127.0.0.1:54322/postgres"


@pytest.fixture(scope="session")
def database_url() -> str:
    url = os.environ.get("METRIMUNCH_TEST_DATABASE_URL", LOCAL_DATABASE)
    try:
        psycopg.connect(url, connect_timeout=2).close()
    except psycopg.OperationalError:
        pytest.skip("Local database not running (start it with `npm run db:start`).")
    return url


@pytest.fixture
def db(database_url: str) -> Iterator[psycopg.Connection[dict[str, object]]]:
    with psycopg.connect(database_url, row_factory=dict_row, autocommit=True) as conn:
        yield conn


@pytest.fixture
def unique_slug() -> str:
    return f"test-{uuid.uuid4().hex[:10]}"


def remove_source(
    conn: psycopg.Connection[dict[str, object]], source_slug: str, vendor_slug: str | None
) -> None:
    """Deletes everything a test source created, in dependency order."""
    if vendor_slug:
        # Menu items first: ingredients can't be deleted while options still use them.
        conn.execute(
            "delete from public.menu_items where vendor_id in (select id from public.vendors where slug = %s)",
            (vendor_slug,),
        )
        conn.execute("delete from public.vendors where slug = %s", (vendor_slug,))
    source = conn.execute(
        "select id from public.sources where slug = %s", (source_slug,)
    ).fetchone()
    if source is None:
        return
    conn.execute(
        "delete from public.price_observations where source_document_id in "
        "(select id from public.source_documents where source_id = %s)",
        (source["id"],),
    )
    conn.execute(
        "delete from public.data_quality_issues where run_id in "
        "(select id from public.ingestion_runs where source_id = %s)",
        (source["id"],),
    )
    conn.execute("delete from public.ingestion_runs where source_id = %s", (source["id"],))
    conn.execute(
        "update public.source_documents set superseded_by = null where source_id = %s",
        (source["id"],),
    )
    conn.execute("delete from public.source_documents where source_id = %s", (source["id"],))
    conn.execute("delete from public.sources where id = %s", (source["id"],))
