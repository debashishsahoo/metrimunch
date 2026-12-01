# Database

Postgres 17 on Supabase. The schema is defined entirely in `supabase/migrations/`, one file per concern.

| Migration                         | Concern                                                                                     |
| --------------------------------- | ------------------------------------------------------------------------------------------- |
| `…120000_foundations`             | `private` helper schema, `is_admin()`, shared enums                                         |
| `…120100_organisations`           | `vendors`, `vendor_locations`, `brands`                                                     |
| `…120200_provenance`              | `sources` (with access review), `source_documents`                                          |
| `…120300_packaged_products`       | categories, products, variants, barcodes, alcohol attributes, generic foods                 |
| `…120400_restaurant_menus`        | menu items, size variants, components, modifier groups and options, official configurations |
| `…120500_nutrition`               | `nutrition_profiles`, micronutrients, `preferred_nutrition_profiles` view                   |
| `…120600_pricing`                 | `price_observations`, `current_prices` view, `record_price_observation()`                   |
| `…120700_ingestion_and_sync`      | ingestion runs and events, staging, data-quality issues, sync schedules                     |
| `…120800_optimisation_cache`      | cached optimiser results and invalidation triggers                                          |
| `…120900_user_data`               | profiles, preferences, targets, custom foods, saved meals, diary, favourites                |
| `…20261130090000_catalog_entries` | `catalog_entries` and `catalog_facets` views for browsing and search                        |
| `…20261201090000_diary_additions` | published kcal on diary entries and custom foods; a name on saved meal items                |

## Relationships

```mermaid
erDiagram
  vendors ||--o{ vendor_locations : has
  vendors ||--o{ menu_items : sells
  brands ||--o{ products : makes
  product_categories ||--o{ products : groups
  products ||--o{ product_variants : "pack sizes"
  product_variants ||--o{ product_barcodes : identified_by
  products ||--o| alcohol_attributes : "if alcoholic"
  product_variants ||--o| alcohol_container_attributes : "if alcoholic"
  menu_items ||--o{ menu_item_variants : sizes
  menu_item_variants ||--o{ variant_components : "standard build"
  menu_item_variants ||--o{ modifier_groups : offers
  modifier_groups ||--o{ modifier_options : contains
  menu_item_variants ||--o{ menu_configurations : "official builds"
  sources ||--o{ source_documents : publishes
  source_documents ||--o{ nutrition_profiles : cites
  source_documents ||--o{ price_observations : cites
  sources ||--o{ ingestion_runs : refreshed_by
  menu_item_variants ||--o{ optimisation_results : cached_for
```

## Modelling choices

**Formulation and pack are separate.** `products` is one formulation (brand, name, flavour) and carries the
nutrition panel. `product_variants` is one sellable pack and carries prices and barcodes. A 170 g tub and a
4 × 160 g multipack share a panel but not a price, and a unique index on brand, name and flavour stops two similar
products merging.

**Restaurant meals start from official builds.** Restaurants publish nutrition for specific combinations ("bowl,
mild, grilled chicken"). These are stored as `menu_configurations` and act as anchors. Customisations are
`modifier_options` with `delta` nutrition, so a customised meal's total is its closest anchor plus the deltas.

**One nutrition shape.** Every nutrition row has the same typed columns, whatever the food. `NULL` means "not
published" and is never treated as zero. Original printed values are kept in `source_values`. Derived or estimated
rows must explain their method in `derivation`; a check constraint enforces this.

**Exclusive arcs.** A nutrition or price row belongs to exactly one subject. Each possible subject is its own
nullable foreign key, with `CHECK (num_nonnulls(...) = 1)`. See
[decision 0003](decisions/0003-exclusive-arc-subjects.md).

**Price history is the table.** Each `price_observations` row is a period during which one price was seen at one
vendor, location and channel. `record_price_observation()` extends the period if the price is unchanged and starts
a new row if it changed. Nothing is overwritten.

**History by closing rows.** Nutrition rows are never updated in place. A new value closes the old row (`valid_to`)
and inserts a replacement, so earlier values remain auditable.

**Cache invalidation in the database.** Triggers on nutrition, prices and menu structure bump the variant's
`data_version` and delete its cached optimiser results in the same transaction, so a stale recommendation can't be
served.

**Diary snapshots.** Diary entries copy the nutrition and price at logging time, so past days don't change when the
catalog is updated. Saved meals are templates and are recalculated from current data.

## Browsing: `catalog_entries`

Explore and search read one view that brings restaurant items (their default size and standard build) and
packaged products (each pack) into a single shape: per-serving nutrition, the lowest current price, and value
metrics (protein per dollar, kcal per dollar, cost per 10 g of protein, price per 100 g or ml, standard drinks).

- Per-serving nutrition comes from a per-serving profile where one exists. Otherwise it is scaled from the
  per-100 g/ml panel using the pack's serving size, and `nutrition_is_scaled` says so. Grams are never converted to
  millilitres.
- A missing input makes every value built on it `NULL`; filters and sorts put `NULL` last.
- `catalog_facets` lists the restaurants and categories present, for filter menus.

The view is computed on every request, which is fine at the current size (dozens of entries, well under a
millisecond per row). If the catalog grows into the thousands, the plan is to make it a materialised view refreshed
at the end of each ingestion run, with a trigram index on `search_text`.

## Tests

`supabase/tests/*.test.sql` (pgTAP) cover: RLS enabled on every table, `security_invoker` on every view, no write
grants for anonymous users, user isolation (including cross-user foreign keys), admin-only internals, nutrition
sanity constraints, price history behaviour, cache invalidation, menu integrity, and the catalog view's arithmetic
(checked against hand calculations).
