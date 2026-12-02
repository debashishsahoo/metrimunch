"""The registry of real data sources and the decision on how each may be accessed.

Every source records the terms we read, when, and what they allow. That
decision lives here in code review, not in someone's memory, and is copied
into the `sources` table on every run so the app can show it.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date
from typing import Literal

AccessMethod = Literal["api", "document_download", "html_scrape", "browser_automation", "manual"]
SourceType = Literal[
    "official_pdf",
    "official_webpage",
    "official_ordering",
    "retailer_listing",
    "manufacturer",
    "licensed_database",
    "community_database",
    "manual_entry",
]


@dataclass(frozen=True)
class SourceDefinition:
    slug: str
    name: str
    source_type: SourceType
    homepage_url: str
    access_method: AccessMethod
    access_allowed: bool
    terms_url: str | None
    terms_reviewed_on: date | None
    access_notes: str
    # The restaurant or retailer this source describes, if it describes one.
    vendor: Vendor | None = None
    refresh_interval_days: int = 30
    # Shown wherever this source's data appears, when its licence asks for credit.
    attribution: str | None = None


@dataclass(frozen=True)
class Vendor:
    slug: str
    name: str
    vendor_type: Literal["restaurant_chain", "supermarket", "liquor_retailer", "convenience"]
    website: str


GYG_NUTRITION = SourceDefinition(
    slug="gyg-nutrition-guide",
    name="Guzman y Gomez Allergen and Nutritional Guide (Australia)",
    source_type="official_pdf",
    homepage_url="https://www.guzmanygomez.com.au/nutrition/",
    access_method="manual",
    access_allowed=True,
    terms_url="https://www.guzmanygomez.com.au/terms-conditions/",
    terms_reviewed_on=date(2026, 11, 30),
    access_notes=(
        "Terms cl. 5.2(g) prohibit using software to scrape or extract information from the "
        "website or app. The guide is therefore downloaded by hand from the nutrition page and "
        "parsed locally; no automated requests are made to GYG. Prices are entered by hand."
    ),
    vendor=Vendor(
        "guzman-y-gomez", "Guzman y Gomez", "restaurant_chain", "https://www.guzmanygomez.com.au"
    ),
    attribution=(
        "Nutrition figures from Guzman y Gomez's published Allergen and Nutritional Guide. MetriMunch isn't affiliated with or endorsed by Guzman y Gomez."
    ),
)

ZAMBRERO_NUTRITION = SourceDefinition(
    slug="zambrero-nutrition-guide",
    name="Zambrero Nutritional Information (Australia)",
    source_type="official_pdf",
    homepage_url="https://www.zambrero.com.au/allergens",
    access_method="manual",
    access_allowed=True,
    terms_url="https://www.zambrero.com.au/legal-information#terms-conditions",
    terms_reviewed_on=date(2026, 11, 30),
    access_notes=(
        "General terms cl. 8.4(e) do not authorise systematic downloading or scraping. The "
        "nutrition PDF is downloaded by hand from the allergens page and parsed locally. "
        "Cl. 9.2 invites requests for permission to reuse content."
    ),
    vendor=Vendor("zambrero", "Zambrero", "restaurant_chain", "https://www.zambrero.com.au"),
    attribution=(
        "Nutrition figures from Zambrero's published Nutritional Information. MetriMunch isn't affiliated with or endorsed by Zambrero."
    ),
)

SUBWAY_NUTRITION = SourceDefinition(
    slug="subway-nutrition-guide",
    name="Subway Australia Nutrition Information",
    source_type="official_pdf",
    homepage_url="https://subway.com/en-au/menunutrition/nutrition",
    access_method="manual",
    access_allowed=True,
    terms_url="https://www.subway.com/en-AU/legal/termsofuse",
    terms_reviewed_on=date(2026, 11, 30),
    access_notes=(
        "Terms section 6 prohibits robots, scrapers and republishing content, and the guide's host "
        "doesn't answer non-browser requests. The guide is therefore downloaded by hand from the "
        "nutrition page and parsed locally; no automated requests are made to Subway."
    ),
    vendor=Vendor("subway", "Subway", "restaurant_chain", "https://subway.com/en-au"),
    attribution=(
        "Nutrition figures from Subway Australia's published Nutrition Information. MetriMunch isn't affiliated with or endorsed by Subway."
    ),
)

MANUAL_PRICES = SourceDefinition(
    slug="manual-price-collection",
    name="Prices recorded by hand",
    source_type="manual_entry",
    homepage_url="",
    access_method="manual",
    access_allowed=True,
    terms_url=None,
    terms_reviewed_on=None,
    access_notes="Prices seen in a named store or on an official listing, entered via CSV with the date seen.",
)

OPEN_FOOD_FACTS = SourceDefinition(
    slug="open-food-facts",
    name="Open Food Facts",
    source_type="community_database",
    homepage_url="https://world.openfoodfacts.org",
    access_method="api",
    access_allowed=True,
    terms_url="https://world.openfoodfacts.org/terms-of-use",
    terms_reviewed_on=date(2026, 11, 30),
    access_notes=(
        "Open data under the Open Database License (attribution and share-alike); product photos "
        "are CC BY-SA and aren't used. Read through the public API with a User-Agent naming the "
        "app, under the published limits (15 product reads and 10 searches a minute). Only a "
        "curated list of barcodes is read. Crowd-sourced, so stored as third-party data."
    ),
    attribution=(
        "Data from Open Food Facts contributors, available under the Open Database License (ODbL)."
    ),
)

MAD_MEX_CALCULATOR = SourceDefinition(
    slug="mad-mex-nutrition-calculator",
    name="Mad Mex Nutritional Calculator (Australia)",
    source_type="official_webpage",
    homepage_url="https://www.madmex.com.au/nutritioncalculator/",
    access_method="manual",
    access_allowed=True,
    terms_url="https://www.madmex.com.au/terms-conditions/",
    terms_reviewed_on=date(2026, 12, 1),
    access_notes=(
        "Each menu item's standard ingredients and every ingredient's per-serve values, read from "
        "the calculator page in a browser (capture/madmex-calculator.js); no extra requests. Mad "
        "Mex's terms prohibit data mining; the project owner decided on 2026-12-01 to use the "
        "published figures anyway for this non-commercial project, credit Mad Mex wherever "
        "they're shown, and withdraw them on request (ADR 0010)."
    ),
    vendor=Vendor("mad-mex", "Mad Mex", "restaurant_chain", "https://www.madmex.com.au"),
    attribution=(
        "Nutrition figures from Mad Mex's Nutritional Calculator. MetriMunch isn't affiliated "
        "with or endorsed by Mad Mex."
    ),
)

MAD_MEX_ORDERING = SourceDefinition(
    slug="mad-mex-ordering-prices",
    name="Mad Mex online ordering (prices)",
    source_type="official_ordering",
    homepage_url="https://order.madmex.com.au",
    access_method="manual",
    access_allowed=True,
    terms_url="https://www.madmex.com.au/terms-conditions/",
    terms_reviewed_on=date(2026, 12, 2),
    access_notes=(
        "Prices for one named store, read in a browser from each item's customise panel in the "
        "ordering app, one item at a time; no sign-in, nothing ordered. Mad Mex's terms prohibit "
        "data mining; the project owner decided on 2026-12-01 to record store prices anyway for "
        "this non-commercial project, credit Mad Mex wherever they're shown, and withdraw them on "
        "request (ADR 0010)."
    ),
    vendor=MAD_MEX_CALCULATOR.vendor,
    attribution=(
        "Prices from Mad Mex's online ordering for the named store. MetriMunch isn't affiliated "
        "with or endorsed by Mad Mex."
    ),
)

GRILLD_ORDERING = SourceDefinition(
    slug="grilld-ordering",
    name="Grill'd online ordering (nutrition and prices)",
    source_type="official_ordering",
    homepage_url="https://ordering.digital.grilld.com.au",
    access_method="manual",
    access_allowed=True,
    terms_url="https://grilld.com.au/legal-information",
    terms_reviewed_on=date(2026, 12, 1),
    access_notes=(
        "Each item's nutrition table, price, bun choices and the extras, additions and removals "
        "Grill'd's ordering app offers, for one named restaurant: read in a browser by opening each "
        "product in the app a second apart (capture/grilld-ordering.js); no sign-in, nothing "
        "ordered. Grill'd's terms restrict storing its content; the project owner decided on "
        "2026-12-01 to use it anyway for this non-commercial project, credit Grill'd wherever it's "
        "shown, and withdraw it on request (ADR 0010). Grill'd publishes no figures for single "
        "ingredients, so add-ons and removals are offered with their price only."
    ),
    vendor=Vendor("grilld", "Grill'd", "restaurant_chain", "https://grilld.com.au"),
    attribution=(
        "Nutrition and prices from Grill'd's online ordering for the named restaurant. MetriMunch "
        "isn't affiliated with or endorsed by Grill'd."
    ),
)

GYG_ORDERING = SourceDefinition(
    slug="gyg-ordering-prices",
    name="Guzman y Gomez online ordering (prices)",
    source_type="official_ordering",
    homepage_url="https://order.guzmanygomez.com.au",
    access_method="manual",
    access_allowed=True,
    terms_url="https://www.guzmanygomez.com.au/terms-conditions/",
    terms_reviewed_on=date(2026, 12, 1),
    access_notes=(
        "Prices for one named store, read from the menu the ordering site had already loaded in a "
        "browser (capture/gyg-ordering.js); no extra requests, no sign-in, nothing ordered. GYG's "
        "terms (cl. 5.2(g)) prohibit software extraction from the site; the project owner decided "
        "on 2026-12-01 to collect store prices anyway for this non-commercial project, credit GYG "
        "wherever they're shown, and withdraw them on request (ADR 0010). Captured at most monthly."
    ),
    vendor=GYG_NUTRITION.vendor,
    attribution=(
        "Prices from Guzman y Gomez's online ordering for the named store. MetriMunch isn't "
        "affiliated with or endorsed by Guzman y Gomez."
    ),
)

ZAMBRERO_ORDERING = SourceDefinition(
    slug="zambrero-ordering-prices",
    name="Zambrero online ordering (prices)",
    source_type="official_ordering",
    homepage_url="https://www.zambrero.com.au/order-online",
    access_method="manual",
    access_allowed=True,
    terms_url="https://www.zambrero.com.au/terms-and-conditions",
    terms_reviewed_on=date(2026, 12, 1),
    access_notes=(
        "Prices for one named store, read off the ordering site's menu in a browser and entered "
        "as a price sheet; no sign-in, nothing ordered. Zambrero's terms restrict copying site "
        "content; the project owner decided on 2026-12-01 to record store prices anyway for this "
        "non-commercial project, credit Zambrero wherever they're shown, and withdraw them on "
        "request (ADR 0010)."
    ),
    vendor=ZAMBRERO_NUTRITION.vendor,
    attribution=(
        "Prices from Zambrero's online ordering for the named store. MetriMunch isn't affiliated "
        "with or endorsed by Zambrero."
    ),
)

SUBWAY_ORDERING = SourceDefinition(
    slug="subway-ordering-prices",
    name="Subway online ordering (prices)",
    source_type="official_ordering",
    homepage_url="https://order.subway.com/en-au",
    access_method="manual",
    access_allowed=True,
    terms_url="https://order.subway.com/en-au/tandcs",
    terms_reviewed_on=date(2026, 12, 1),
    access_notes=(
        "Prices for one named store, read in a browser from the ordering site's menu and product "
        "pages (capture/subway-ordering.js: one page at a time, a second apart); no sign-in, "
        "nothing ordered. Subway's terms forbid automated access; the project owner decided on "
        "2026-12-01 to collect store prices anyway for this non-commercial project, credit Subway "
        "wherever they're shown, and withdraw them on request (ADR 0010)."
    ),
    vendor=SUBWAY_NUTRITION.vendor,
    attribution=(
        "Prices from Subway's online ordering for the named store. MetriMunch isn't affiliated "
        "with or endorsed by Subway."
    ),
)


def _retailer_listing(
    slug: str, name: str, vendor: Vendor, homepage: str, terms: str
) -> SourceDefinition:
    """A retailer's own website, read product by product in a browser like a shopper would."""
    owner = name if name.endswith("'s") else f"{name}'s"  # "Dan Murphy's website", not "Murphy's's"
    return SourceDefinition(
        slug=slug,
        name=f"{name} website (prices)",
        source_type="retailer_listing",
        homepage_url=homepage,
        access_method="manual",
        access_allowed=True,
        terms_url=terms,
        terms_reviewed_on=date(2026, 12, 1),
        access_notes=(
            f"Shelf prices read from {owner} public search and product pages in a browser, one "
            "search at a time, and entered as a price sheet; no sign-in, nothing bought, none of "
            "the site's internal data services called. The retailer's terms restrict copying or "
            "automated access; the project owner decided on 2026-12-01 to record a small curated "
            f"set of prices anyway for this non-commercial project, credit {name} wherever they're "
            "shown, and withdraw them on request (ADR 0010)."
        ),
        vendor=vendor,
        attribution=f"Prices from {owner} website. MetriMunch isn't affiliated with or endorsed by {name}.",
    )


WOOLWORTHS_LISTING = _retailer_listing(
    "woolworths-website-prices",
    "Woolworths",
    Vendor("woolworths", "Woolworths", "supermarket", "https://www.woolworths.com.au"),
    "https://www.woolworths.com.au",
    "https://www.woolworths.com.au/shop/discover/about-us/terms-and-conditions",
)
COLES_LISTING = _retailer_listing(
    "coles-website-prices",
    "Coles",
    Vendor("coles", "Coles", "supermarket", "https://www.coles.com.au"),
    "https://www.coles.com.au",
    "https://www.coles.com.au/terms-and-conditions",
)
DAN_MURPHYS_LISTING = _retailer_listing(
    "dan-murphys-website-prices",
    "Dan Murphy's",
    Vendor("dan-murphys", "Dan Murphy's", "liquor_retailer", "https://www.danmurphys.com.au"),
    "https://www.danmurphys.com.au",
    "https://www.danmurphys.com.au/help/info/terms-and-conditions",
)

# Source types whose documents are price sheets.
PRICE_SOURCE_TYPES = {"official_ordering", "retailer_listing", "manual_entry"}

SOURCES = {
    source.slug: source
    for source in (
        GYG_NUTRITION,
        GYG_ORDERING,
        MAD_MEX_CALCULATOR,
        MAD_MEX_ORDERING,
        GRILLD_ORDERING,
        ZAMBRERO_NUTRITION,
        ZAMBRERO_ORDERING,
        SUBWAY_NUTRITION,
        SUBWAY_ORDERING,
        MANUAL_PRICES,
        OPEN_FOOD_FACTS,
        WOOLWORTHS_LISTING,
        COLES_LISTING,
        DAN_MURPHYS_LISTING,
    )
}
