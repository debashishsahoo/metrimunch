# Architecture

## Where to start reading

1. `supabase/migrations/`: the data model, in dependency order. Each file covers one concern, with its tables,
   constraints and access policies together.
2. `packages/core/src/`: the domain maths. Pure functions, each file with its own tests next to it.
3. `apps/web/src/app/`: router, layout and providers, then `features/` for one folder per screen.
   `catalog/` is the shared data layer that Explore and the detail pages build on.

## System overview

```
            ┌──────────────── Vercel (Hobby) ─────────────────┐
 Browser ──▶│ React PWA (Vite). packages/core runs here:      │
            │ calculations and the optimiser, client-side     │
            └───────────────┬─────────────────────────────────┘
                            │ supabase-js, publishable key, RLS
            ┌───────────────▼──────── Supabase (Free) ────────┐
            │ Postgres: catalog (public read), user data      │
            │ (owner-only), ingestion internals (admin-only)  │
            │ Auth: email magic link and Google               │
            └───────────────▲─────────────────────────────────┘
                            │ secret key (GitHub Actions secret only)
            ┌───────────────┴──────── GitHub Actions ─────────┐
            │ CI on every PR; scheduled ingestion (Phase 7)   │
            └─────────────────────────────────────────────────┘
```

## Key decisions

Each has a short decision record in [`decisions/`](decisions/).

| Decision                                                                                    | Record                                                          |
| ------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| Domain logic lives in a framework-free TypeScript package shared by the browser and scripts | [0001](decisions/0001-pure-core-package.md)                     |
| No custom API server: Postgres, row-level security and a few views cover reads              | [0002](decisions/0002-no-api-server.md)                         |
| Nutrition and prices attach to subjects through exclusive-arc foreign keys                  | [0003](decisions/0003-exclusive-arc-subjects.md)                |
| Guests keep data locally and migrate it on sign-up, instead of using anonymous auth         | [0004](decisions/0004-local-first-guests.md)                    |
| Sources whose terms prohibit scraping are collected by hand and parsed locally              | [0005](decisions/0005-manual-collection-where-terms-require.md) |

## Web app structure

```
apps/web/src/
  app/              router, providers, layout (top bar, tab bar, side rail), theme
  features/<name>/  one folder per screen or capability; features don't import each other
  components/ui/    small shared primitives (Button, EmptyState, PageHeader)
  components/brand/ logo and wordmark
  catalog/          shared browsing data layer: URL filters, catalog queries, price and source lookups
  components/catalog/ cards, nutrition panel, price list, trust notes and citations used across pages
  components/data/  sample-data badge
  config/brand.ts   name, tagline, disclaimer and core colours, kept in one place
  lib/              Supabase client, env validation, formatting, generated DB types
  styles/           Tailwind entry point and design tokens
```

## Ingestion

`ingestion/` is a Python package with one adapter per source. Adapters turn a document into shared records; the
pipeline validates, stages and promotes them in a single transaction. See [ingestion.md](ingestion.md).

```
ingestion/metrimunch_ingest/
  sources.py        the source registry and each source's access decision
  models.py         the records every adapter produces
  extract/          PDF lines with word positions
  adapters/<name>/  layout-specific parsing and mapping
  validate/         nutrition and menu rules, build-level quarantine
  load/             runs, staging and promotion (psycopg)
  pipeline.py       one run end to end
  prices.py         manual price sheets
  cli.py            run / import-prices / issues / sources
```

## Security model in one paragraph

The browser uses only the publishable key. Row-level security is enabled on every table, and a pgTAP test fails if
a new table forgets it. Catalog tables grant `select` to everyone and nothing else. User tables allow each
operation only where `user_id = auth.uid()`, and composite foreign keys stop a user referencing another user's
private rows. Ingestion tables are readable by admins only, through a JWT `app_metadata.role` claim that only the
service role can set. Only the ingestion job, which holds the secret key in CI, can write catalog data.
