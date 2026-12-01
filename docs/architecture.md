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
            │ CI on every PR; daily refresh check; keep-alive │
            └─────────────────────────────────────────────────┘
```

## Key decisions

Each has a short decision record in [`decisions/`](decisions/).

| Decision                                                                                    | Record                                                                    |
| ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Domain logic lives in a framework-free TypeScript package shared by the browser and scripts | [0001](decisions/0001-pure-core-package.md)                               |
| No custom API server: Postgres, row-level security and a few views cover reads              | [0002](decisions/0002-no-api-server.md)                                   |
| Nutrition and prices attach to subjects through exclusive-arc foreign keys                  | [0003](decisions/0003-exclusive-arc-subjects.md)                          |
| Guests keep data locally and migrate it on sign-up, instead of using anonymous auth         | [0004](decisions/0004-local-first-guests.md)                              |
| Sources whose terms prohibit scraping are collected by hand and parsed locally              | [0005](decisions/0005-manual-collection-where-terms-require.md)           |
| Customised totals start from the closest published build and never treat unknowns as zero   | [0006](decisions/0006-customised-totals.md)                               |
| The optimiser is an exact branch-and-bound search that runs in a Web Worker                 | [0007](decisions/0007-exact-optimiser-in-the-browser.md)                  |
| Scheduled refresh checks daily; admin requests are rows, so no GitHub token leaves GitHub   | [0008](decisions/0008-scheduled-refresh-without-a-stored-github-token.md) |
| Chain figures are published with credit, and withdrawn the same day if a chain asks         | [0009](decisions/0009-publish-chain-figures-with-credit.md)               |

## Web app structure

```
apps/web/src/
  app/              router, providers, layout (top bar, tab bar, side rail), theme
  features/<name>/  one folder per screen or capability; features don't import each other
  components/ui/    small shared primitives (Button, EmptyState, PageHeader)
  components/brand/ logo and wordmark
  catalog/          shared browsing data layer: URL filters, catalog queries, menu models, price and source lookups
  diary/            the diary's data layer: schemas, the guest (IndexedDB) and account (Supabase) stores, logging
  components/catalog/ cards, nutrition panel, price list, trust notes and citations used across pages
  components/data/  sample-data badge
  config/brand.ts   name, tagline, disclaimer and core colours, kept in one place
  lib/              Supabase client, env validation, formatting, generated DB types
  styles/           Tailwind entry point and design tokens
```

## How a customised order is totalled

`packages/core/src/customisation/calculate.ts` does this in one pass, and the menu page, the option hints and (from
Phase 5) the optimiser all call it, so they can't disagree.

1. Pick the published build that matches the most choose-one picks (filling, heat); the standard build wins ties.
2. For each choose-one group that differs, use the option's published change, or the difference between two published
   builds that differ only in that group. An exact pair is "calculated from official"; a pair that differs elsewhere
   too is an estimate.
3. For extras, add the published change once per unit beyond the build. Only extra units are charged.
4. A nutrient is known in the total only if every term knows it. A change with no published figures makes the total
   incomplete, and the app shows a dash rather than a partial sum.

Each step becomes a line of the "how we calculated this" trace, with its own status.

## How the diary stores things

A diary entry is a **snapshot**: it copies the nutrition and price at the moment it's logged (`core/diary/snapshot.ts`),
so a past day never changes when a menu is updated. It still links back to the item, so it can be logged again.
Saved meals are the opposite: templates that are recalculated from current data each time they're logged.

Day totals (`core/diary/day.ts`) count gaps: if one entry has no published fibre, the day shows "at least" the sum of
the rest. Targets are effective-dated (`core/diary/targets.ts`), so changing a goal doesn't rewrite earlier days.

Guests' diaries live on the device and move into their account when they sign in ([0004](decisions/0004-local-first-guests.md)).

## Offline and installing

The app is an installable PWA (`apps/web/pwa.config.ts`, built by `vite-plugin-pwa`).

- **The app itself** (scripts, styles, fonts, icons) is stored when it's installed, so it opens with no connection.
  Each page's code is a separate chunk, loaded the first time the page is visited.
- **Catalog data** is cached as it's viewed: the network is tried first, and the last copy is used offline. Only an
  allowlist of public catalog tables is cached, and a request that embeds anything private (the admin page reads
  sources with their schedules) is skipped, so nothing about an account is left on a shared device after sign-out. A
  test pins the rule down (`src/app/pwa/cacheRule.test.ts`).
- **The diary**: a guest's diary is on the device and works offline. An account's changes wait while offline and are
  sent on reconnect, as long as the app stays open; the app says so when it happens.
- **Updates** wait for the person to choose "Reload", so nothing they're in the middle of is lost.

`npm run check:pwa -w apps/web` checks all of this in a real (headless) Chrome against the production build, and
`npm run check:a11y -w apps/web` runs axe-core on the main pages at phone and desktop widths, in light and dark.

## How the optimiser searches

`packages/core/src/optimiser/search.ts` is the entry point (`optimise(model, request)`).

1. `request.ts` defines the goals (the same seven as the database enum), limits and completeness presets.
2. `objectives.ts` turns each goal into a score (higher is better) and a bound: the best score any order could
   reach if each total lands anywhere in a given range.
3. `items.ts` lists the extras the search may change for one starting build, with what each quantity changes.
   Anything without published figures is pinned to what the build already has.
4. `search.ts` tries each choose-one combination, then walks the extras depth-first, dropping a branch as soon as
   its ranges can't meet the limits or beat the best order so far.
5. `explain.ts` describes the winner as changes from the standard order and names the limits it sits against.

`bruteForce.ts` is the test oracle: it tries every order with the ordinary calculator. Property tests check the two
agree on hundreds of random menus.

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
