"""A small, polite client for the Open Food Facts API.

Their published limits are 15 product reads and 10 searches a minute per
IP address. This client stays under both by waiting between requests, sends
a User-Agent that names the app (as they ask), and treats 403 and 429 as a
refusal: the run stops instead of retrying.

Docs: https://openfoodfacts.github.io/openfoodfacts-server/api/
"""

from __future__ import annotations

import json
import os
import time
import urllib.error
import urllib.parse
import urllib.request
from collections.abc import Callable
from typing import Any

from metrimunch_ingest.retry import AccessRefusedError, TemporaryError, with_retries

BASE_URL = "https://world.openfoodfacts.org"
SEARCH_URL = "https://search.openfoodfacts.org"
# Seconds between requests: 60/15 = 4 for product reads, 60/10 = 6 for searches, plus a margin.
PRODUCT_INTERVAL_S = 4.5
SEARCH_INTERVAL_S = 6.5

# Only what the importer uses, so each response stays small.
PRODUCT_FIELDS = ",".join(
    [
        "code",
        "product_name",
        "product_name_en",
        "brands",
        "quantity",
        "product_quantity",
        "product_quantity_unit",
        "serving_size",
        "serving_quantity",
        "serving_quantity_unit",
        "nutrition_data_per",
        "nutriments",
        "categories_tags",
        "countries_tags",
        "last_modified_t",
    ]
)

Fetch = Callable[[urllib.request.Request], Any]


def user_agent() -> str:
    """Names the app. A contact can be added with METRIMUNCH_CONTACT (an address you choose to publish)."""
    contact = os.environ.get("METRIMUNCH_CONTACT")
    return f"MetriMunch-ingest/0.1 ({contact})" if contact else "MetriMunch-ingest/0.1"


def _open(request: urllib.request.Request) -> Any:
    with urllib.request.urlopen(request, timeout=30) as response:
        return json.load(response)


class OpenFoodFactsClient:
    def __init__(
        self,
        fetch: Fetch = _open,
        sleep: Callable[[float], None] = time.sleep,
        clock: Callable[[], float] = time.monotonic,
    ) -> None:
        self._fetch = fetch
        self._sleep = sleep
        self._clock = clock
        self._last_request: float | None = None
        self.requests_made = 0

    def _get(
        self, path: str, params: dict[str, str], interval_s: float, base_url: str = BASE_URL
    ) -> Any:
        if self._last_request is not None:
            wait = interval_s - (self._clock() - self._last_request)
            if wait > 0:
                self._sleep(wait)
        url = f"{base_url}{path}?{urllib.parse.urlencode(params)}"
        request = urllib.request.Request(url, headers={"User-Agent": user_agent()})

        def attempt() -> Any:
            self._last_request = self._clock()
            self.requests_made += 1
            try:
                return self._fetch(request)
            except urllib.error.HTTPError as error:
                if error.code == 404:
                    return None
                if error.code in (401, 403, 429):
                    raise AccessRefusedError(f"Open Food Facts answered {error.code}") from error
                if error.code >= 500:
                    raise TemporaryError(f"Open Food Facts answered {error.code}") from error
                raise
            except (urllib.error.URLError, TimeoutError) as error:
                raise TemporaryError(str(error)) from error

        return with_retries(attempt, attempts=3, base_delay_s=interval_s, sleep=self._sleep)

    def product(self, barcode: str) -> dict[str, Any] | None:
        """One product by barcode, or None if Open Food Facts doesn't have it."""
        body = self._get(
            f"/api/v2/product/{barcode}.json", {"fields": PRODUCT_FIELDS}, PRODUCT_INTERVAL_S
        )
        if not isinstance(body, dict) or body.get("status") != 1:
            return None
        product = body.get("product")
        return product if isinstance(product, dict) else None

    def search(self, category: str, country: str, page_size: int = 40) -> list[dict[str, Any]]:
        """Products in a category sold in a country, most scanned first, for choosing what to import.

        Uses Open Food Facts' search service (search.openfoodfacts.org); the
        older /api/v2/search endpoint is often overloaded.
        """
        body = self._get(
            "/search",
            {
                "q": f'countries:"en:{country}" AND categories:"en:{category}"',
                "page_size": str(page_size),
                "sort_by": "-unique_scans_n",
                "fields": "code,product_name,brands,quantity,serving_size",
            },
            SEARCH_INTERVAL_S,
            base_url=SEARCH_URL,
        )
        hits = body.get("hits") if isinstance(body, dict) else None
        return [hit for hit in hits if isinstance(hit, dict)] if isinstance(hits, list) else []
