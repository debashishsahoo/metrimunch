# Data ingestion

The `ingestion/` package turns official documents and manually collected prices into catalog data. It never writes
to the live catalog directly: every run is recorded, every record is staged and validated, and promotion happens in
a single transaction.

## How a run works

```
downloaded PDF ──▶ adapter ──▶ menu records ──▶ validation ──▶ staging ──▶ promotion (one transaction)
                     │                              │              │              │
                 layout-specific             errors withhold   kept as read,   upsert structure,
                 parsing                     the smallest      with issues     add or confirm facts,
                                             affected build                    keep history
```

1. **Register.** The source (with its access decision) and its vendor are upserted, and an `ingestion_runs` row is
   created. A partial unique index allows only one running run per source.
2. **Select the document.** Given several files, the newest Australian guide is chosen by the date printed in the
   document. A document older than the current one is refused, and an identical file already ingested is skipped.
3. **Read.** The adapter parses the PDF into shared records: menu items, sizes, option groups, official builds and
   nutrition facts, each with the page and row it came from.
4. **Validate.** Every fact and every item is checked (below). An error withholds the smallest unit it affects:
   one build, or a size whose standard build failed, or the whole item for structural problems.
5. **Stage.** Each item is saved to `staging_records` exactly as read, with its issues in `data_quality_issues`.
6. **Promote.** In one transaction: structure is upserted by slug; each nutrition fact is added, re-cited (same
   values, newer document) or confirmed (same document, `last_verified_at` moves on). Changed values close the old
   row and insert a new one, so history is kept. Items missing from a newer guide are marked `discontinued`, never
   deleted. The document becomes the source's current one.

If anything fails, the transaction rolls back, the catalog is unchanged and the run is recorded as `failed` with
the error.

## Validation rules

| Rule                                                                            | Severity                      | Catches                                                             |
| ------------------------------------------------------------------------------- | ----------------------------- | ------------------------------------------------------------------- |
| kJ and kcal agree within 3%                                                     | warning (3–10%), error (>10%) | misread or misprinted energy                                        |
| Per-100 g energy ≤ 3,800 kJ, macros ≤ 100 g                                     | error                         | impossible values, such as Zambrero's printed "1976 kcal" per 100 g |
| No negative absolute amounts                                                    | error                         | sign errors                                                         |
| Sugars ≤ carbohydrate, saturated ≤ total fat                                    | error                         | swapped columns                                                     |
| Energy within 15% of 17p + 17c + 37f + 8 fibre                                  | warning                       | values read from the wrong column                                   |
| Per-serve and per-100 g imply the same serve weight                             | warning                       | one value in the wrong column                                       |
| A single option changes energy by ≤ 5,000 kJ                                    | error                         | misread deltas                                                      |
| One default size, one standard build per size, one default per choose-one group | error                         | structural mapping mistakes                                         |

Warnings never block promotion; they stay open for a person to review with `python -m metrimunch_ingest issues`.

## Sources

| Source                           | Access                                                     | Adapter             | What it yields                                                                |
| -------------------------------- | ---------------------------------------------------------- | ------------------- | ----------------------------------------------------------------------------- |
| Guzman y Gomez nutrition guide   | Downloaded by hand (terms prohibit scraping)               | `adapters/gyg`      | Items by filling and size, spicy and swap deltas, extras with portion weights |
| Zambrero nutritional information | Downloaded by hand (terms prohibit systematic downloading) | `adapters/zambrero` | Items by filling and size, per serve and per 100 g, excluding sauce           |
| Manual price sheets              | CSV                                                        | `prices.py`         | Prices by store, channel and date                                             |

Access decisions are recorded in `metrimunch_ingest/sources.py` and copied to the `sources` table on every run.
See [decision 0005](decisions/0005-manual-collection-where-terms-require.md).

### What isn't imported yet

Parsers only import layouts they understand completely; everything else becomes a review issue rather than a guess.

- **GYG:** dipping-sauce add-ons for crispy chicken tenders, "Caesar Dressing Only", and the brekkie "add spicy"
  change.
- **Zambrero:** sauces and guacamole (multi-row headers), corn chips and add-ons, the vegan range, Doctor's Order
  and Loaded Chips (irregular layouts; the Doctor's Order table also prints sodium in grams where milligrams are
  meant).

### Known gaps

- If a newer guide drops an option or a size that an earlier guide had, it stays in the catalog. Removing it would
  also remove its price history, so this needs a status flag (planned with the admin review screen in Phase 7).
- A run left "running" for over two hours is treated as crashed and released when the next run starts.

## Running it

```bash
cd ingestion
python3 -m venv .venv && .venv/bin/pip install -e ".[dev]"
export METRIMUNCH_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres
```

```bash
.venv/bin/python -m metrimunch_ingest run gyg-nutrition-guide --file downloads/guide.pdf --url "<where it came from>"
```

```bash
.venv/bin/python -m metrimunch_ingest import-prices prices/gyg-fitzroy.csv
```

```bash
.venv/bin/python -m metrimunch_ingest issues
```

The database URL is never defaulted, so a run can't write to the wrong database by accident. Downloaded PDFs go in
`ingestion/downloads/`, which is gitignored.

## Subway

Subway publishes every signature item as built (6-inch sub, regular and large wrap, regular and large salad, mini
subs, breakfast, sides) and every part separately: breads, wraps, proteins, cheeses, salad and sauces, at the amount
used on a 6-inch sub, regular wrap or regular salad. The guide is printed twice, per serve and per 100 g.

- **Reading it.** A row is any line ending in ten numbers; the name and the bracketed recipe around it (which can run
  over several lines) are joined to it. Headings that carry a note on the same line are still recognised.
- **Customising.** For the sizes the parts are measured on, changes are exact: swap a bread or wrap (the difference
  between two published parts, `official_derived`), add a published part (`official`), or take one away
  (`official_derived`). Large wraps and salads, and footlongs, aren't customisable: Subway doesn't publish their part
  amounts, and its footlong figures are only "approximate" doubles, so footlongs aren't imported.
- **The self-check.** Each recipe's parts must add up to Subway's own figure for the item within 3% of energy. Subs
  and regular wraps do (a Chicken Strips sub's parts give 382.6 kcal against 382 published). Regular salads come out
  about 4% low, because their salad portion is larger than the listed amounts, so salads are offered as published,
  without changes, and each mismatch is raised for review.
- **Known source quirks.** The guide prints Sweet Onion Sauce as 155 kJ and 38.6 kcal, 4% apart, which shows up as a
  warning wherever that sauce is offered.

When a guide stops listing an option, the option is marked discontinued rather than deleted, so its nutrition history
and any prices recorded for it are kept. The app only shows active options.

## Open Food Facts

Supermarket products and drinks come from [Open Food Facts](https://world.openfoodfacts.org), the first source whose
terms allow automated access. Only the barcodes in `ingestion/data/open_food_facts.csv` are read, each with the
MetriMunch category it belongs in, so the catalogue grows deliberately.

- **Choosing products.** `python -m metrimunch_ingest off-candidates yogurts` lists the most-scanned products in an
  Open Food Facts category that are sold in Australia, keeping only Australian barcodes (GS1 prefixes 930–939). Add
  the ones you want to the CSV.
- **Reading them.** The collector runs as part of `sync` (monthly) or with
  `sync --source open-food-facts --force`. It waits between requests to stay under the published limits, names itself
  in the User-Agent (set `METRIMUNCH_CONTACT` to add a contact you're happy to publish), and stops on 403 or 429.
- **What's stored.** Each product's record is a source document (its Open Food Facts page, fingerprinted). Nutrition
  is stored per 100 g or ml as `third_party`, with the raw values kept for audit. Sodium is converted from grams. A
  changed record closes the old figures and adds new ones; an unchanged one is only marked as checked.
- **What's refused.** Products with an unreadable pack size, no energy value (food), no ABV (drinks), or values that
  fail the nutrition rules are not imported, and each becomes a review item.

## Withdrawing a source

`python -m metrimunch_ingest withdraw <source> --reason "<why>"` hides a source's menu items or products (marked
discontinued, never deleted), pauses its schedule and records the reason. Running the ingest again by hand restores
it. See [decision 0009](decisions/0009-publish-chain-figures-with-credit.md).

## Scheduled refresh

`python -m metrimunch_ingest sync` works out which sources are due (their interval has passed, or an admin asked for a
refresh) and deals with each according to its access decision in `sources.py`:

- **Automated and allowed:** its collector runs, with retries for temporary failures and none for refusals.
- **Manual:** nothing is fetched. A "manual refresh due" item goes into the review queue, and the GitHub workflow
  opens an issue with the command to run. Running the ingest by hand closes both.

Every check is recorded in `sync_checks`. `--summary file.json` writes what happened, for the workflow to act on.
`--source <slug> --force` refreshes one source even if it isn't due. See
[decision 0008](decisions/0008-scheduled-refresh-without-a-stored-github-token.md).

## Price sheets

Start from `ingestion/templates/prices.csv`. One row per price seen:

| Column                                         | Example                                                           | Notes                                            |
| ---------------------------------------------- | ----------------------------------------------------------------- | ------------------------------------------------ |
| `vendor_slug`                                  | `guzman-y-gomez`                                                  | must exist                                       |
| `location_external_id`                         | `GYG-FITZROY`                                                     | any stable id; the store is created on first use |
| `location_name`, `suburb`, `state`, `postcode` | `GYG Fitzroy`, `Fitzroy`, `VIC`, `3065`                           |                                                  |
| `subject_kind`                                 | `menu_item_variant`, `modifier_option` or `product_variant`       |                                                  |
| `subject_path`                                 | `bowl/regular`, `bowl/regular/extras/extra-grilled-chicken`       | slugs as shown in the app's URLs                 |
| `channel`                                      | `in_store`, `online_pickup`, `online_delivery`, `website_listing` |                                                  |
| `price_aud`                                    | `16.90`                                                           | at most two decimal places                       |
| `is_promotion`, `promotion_label`              | `no`,                                                             |                                                  |
| `observed_on`                                  | `2026-11-30`                                                      | the date the price was seen                      |

Unchanged prices extend the existing price period; a change of more than 40% is imported but flagged for review.
Options can cost `0.00` (a free change); items and products can't. `--source` names where the prices were read: a
chain's ordering site or a retailer's website makes them `official`, the default is "recorded by hand".

## Ordering-site prices

Each chain's prices are for one named store (Melbourne CBD, and Northland for Mad Mex, whose city stores close earlier; decision 0010), captured in a browser with a
script from `ingestion/capture/` and saved to `downloads/`:

| Chain    | Capture                                                                              | Import                                                                           |
| -------- | ------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------- |
| GYG      | `gyg-ordering.js` on the store's menu page: what the page already loaded             | `import-ordering-prices gyg <file>`                                              |
| Subway   | `subway-ordering.js` on the menu page: each product page, a second apart             | `import-ordering-prices subway <file>`                                           |
| Mad Mex  | `madmex-calculator.js` on the Nutritional Calculator (nutrition, not price)          | `run mad-mex-nutrition-calculator --file <file>`                                 |
| Grill'd  | `grilld-ordering.js` after choosing a restaurant: opens each product, a second apart | `run grilld-ordering --file <file>`, then `import-ordering-prices grilld <file>` |
| Mad Mex  | `madmex-ordering.js` after choosing a store: opens each item's customise panel       | `import-ordering-prices madmex <file>`                                           |
| Zambrero | `zambrero-ordering.js` after choosing a store: opens each item's dialog              | `import-ordering-prices zambrero <file>`                                         |

The import matches the ordering site's menu to our items. The standard build's price is the base; a filling or heat
choice costs the difference it makes; extras cost what the site charges for them. Anything without a clear match is
listed as unmatched rather than guessed (GYG's breakfast menu only shows in the morning, for example).

The GYG snapshot also supplies the changes GYG's app offers (leave out, extra serve, add-ons,
swaps): pass it with `run gyg-nutrition-guide --ordering <file>`. Each portion's energy comes from the
ordering menu and its make-up from GYG's published side of the same ingredient (estimated). Zambrero's
leave-outs use Mad Mex's published serves for the same ingredient (estimated); its sauces and guacamole
are Zambrero's own figures. Grill'd publishes no ingredient figures, so its add-ons and removals are
priced but carry no nutrition.

Woolworths, Coles and Dan Murphy's prices are price sheets (above) read off their sites by hand. Zambrero's
price-only add-ons (extra protein, kale slaw and the like) are offered only on the items its app sells them with.

## Tests

`pytest -m "not database"` runs the parser, mapping, validation, selection and CSV tests on synthetic layouts (real
PDFs are never committed). `pytest -m database` runs full pipeline runs against the local database: idempotency,
history, discontinuation, quarantine, rollback on failure, the run lock and the older-document guard.
