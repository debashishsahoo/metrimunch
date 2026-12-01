# MetriMunch

**Eat smarter. Spend smarter.**

MetriMunch is an Australian food, nutrition and price platform. It puts verified nutrition data next to real
Australian prices for restaurant meals, supermarket products and drinks, so you can see what you're eating, what
it costs, and which options give you the most nutrition for your money.

> **Status: in development.** The foundation (schema, security, app shell, auth) and the browsing screens are built
> and tested. No real
> restaurant or product data is loaded yet; the running app uses clearly labelled sample data. See
> [Roadmap](#roadmap) and [Known limitations](#known-limitations).

## Why it exists

Calorie trackers tell you what's in your food. Price comparison sites tell you what it costs. Neither answers the
everyday question: _what should I order or buy to hit my protein target without blowing my budget?_ MetriMunch's
headline feature is a meal-customisation optimiser that works through a restaurant's real modifiers and prices to
find, for example, the cheapest way to get 40 g of protein under 700 kcal at a burrito chain.

## Principles

- **Accuracy over coverage.** Five restaurants with reliable data beat five hundred with guesses.
- **Every number is traceable.** Each value links to the document it came from, the date it was checked, and how
  much to trust it: official, derived, manually collected, estimated or unavailable.
- **Missing means missing.** If a source doesn't publish a value, MetriMunch shows a dash, never a zero or a guess.
- **Prices are local.** A price always carries its store, ordering channel and date. There is no "national price".

## Planned features

| Feature                                                                    | Status              |
| -------------------------------------------------------------------------- | ------------------- |
| Browse and search restaurants, groceries and drinks                        | Built (sample data) |
| Nutrition and price detail with provenance                                 | Built (sample data) |
| Restaurant meal customisation with live totals and a calculation trace     | Built               |
| Side-by-side comparison per serve, per 100 g or ml, or per dollar          | Built               |
| Nutrition for any amount (serves, grams or millilitres)                    | Built               |
| Value metrics (protein per dollar, cost per 10 g protein, price per 100 g) | Built               |
| Meal optimiser: exact branch-and-bound across every restaurant             | Built               |
| Daily food diary: guest mode on the device, then moved into your account   | Built               |
| Scheduled data refresh with an admin page and review queue                 | Built               |
| Installable app that works offline (viewed items and the guest diary)      | Built               |

## Tech stack

| Layer          | Choice                                                                                               |
| -------------- | ---------------------------------------------------------------------------------------------------- |
| Web app        | React 19, TypeScript, Vite, Tailwind CSS v4, React Router, TanStack Query, Zod                       |
| Domain logic   | `packages/core`, pure TypeScript with no framework dependencies (runs in the browser and in scripts) |
| Backend        | Supabase: Postgres 17, Auth (magic link and Google), row-level security                              |
| Data ingestion | Python, pdfplumber, Playwright, Pydantic (Phase 3)                                                   |
| Testing        | Vitest, Testing Library, fast-check, pgTAP                                                           |
| CI and hosting | GitHub Actions, Vercel Hobby, Supabase Free                                                          |

## Architecture overview

```
apps/web          React PWA: UI only, talks to Supabase with the publishable key
packages/core     Units, nutrition maths, value metrics, the meal calculator and the optimiser
supabase/         Migrations, row-level security policies, pgTAP tests, sample seed
ingestion/        Python pipeline: parse official documents, validate, stage, promote
docs/             Architecture, database, development and decision records
```

The browser never holds a privileged key. All catalog reads go through row-level security; user data is visible to
its owner only; ingestion internals are visible to admins only, and only the ingestion job can write the catalog.
More detail is in [docs/architecture.md](docs/architecture.md) and [docs/database.md](docs/database.md).

## Running locally

Prerequisites: Node.js 24 or later, and a Docker-compatible runtime (OrbStack or Docker Desktop) for the local
Supabase stack. The Supabase CLI is installed as a project dependency.

```bash
npm install
```

```bash
npm run db:start
```

`db:start` prints the local API URL and publishable key. Copy `.env.example` to `apps/web/.env.local` and fill them
in, then:

```bash
npm run dev
```

The app runs at http://localhost:5180. Sign-in emails from the local stack are caught by Mailpit at
http://127.0.0.1:54324, so nothing is actually sent.

## Tests

```bash
npm test
```

```bash
npm run db:test
```

`npm test` runs the TypeScript unit and component tests. `npm run db:test` runs the pgTAP suite against the local
database: row-level security on every table, isolation between users, admin-only internals, nutrition sanity
constraints, price history and cache invalidation. CI runs both, plus lint, formatting, type checks, a production
build and a secret scan, on every pull request.

See [docs/development.md](docs/development.md) for the full workflow.

## Roadmap

0. Planning: environment, data-source research, architecture and schema design (done)
1. Foundation: workspace, design system, schema, RLS, auth, CI (done)
2. Core UI: explore, search, filters, detail pages (done)
3. Data ingestion: Python pipeline, official PDF adapters, validation and review (done)
4. Calculations: customisation, modifier pricing, comparisons (done)
5. Optimiser: exact branch-and-bound, cross-restaurant results, completeness presets (done)
6. Diary: guest diary, saved meals, targets, account sync (done)
7. Data sync: scheduled refreshes, rate limits, logs, admin view (done)
8. Coverage: Subway, plus supermarket products, beer and cider via Open Food Facts (done)
9. PWA and polish: installable, offline, pages load on demand, accessibility checked (done)
10. Deployment and final review: security review, headers, runbook (see [docs/deployment.md](docs/deployment.md))

## Data coverage

| Source                                                     | What's loaded                                    | Notes                                                                                                            |
| ---------------------------------------------------------- | ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------- |
| Guzman y Gomez, nutrition guide current at 29 Oct 2026     | 76 menu items, 482 nutrition facts               | Fillings, sizes, spicy and swap changes, extras with portion weights                                             |
| Zambrero, nutritional information correct as of 3 Nov 2026 | 15 menu items, 446 nutrition facts               | Per serve and per 100 g, by filling and size, excluding sauce                                                    |
| Subway Australia, nutrition information May 2026           | 81 menu items, 1,209 nutrition facts             | Subs, wraps, salads, breakfast, sides; 37 sub and wrap sizes customisable from Subway's published parts          |
| Open Food Facts, a curated list of 70 Australian barcodes  | 46 products in 10 categories (6 beers, 4 ciders) | Third-party data under the ODbL, credited on every page; 23 records refused for incomplete or contradictory data |
| Restaurant prices                                          | None yet                                         | Both chains' terms prohibit automated collection; prices are entered by hand from a named store                  |

Each run records issues for review: rows the parsers don't model yet, and inconsistencies in the source documents
themselves (one Zambrero build is withheld because its printed kJ and kcal disagree by 12%). See
[docs/ingestion.md](docs/ingestion.md).

## Known limitations

- **No restaurant prices yet.** They are collected by hand, so value-for-money figures appear only once prices are
  entered. Sample data used for development is flagged in the database and badged in the UI.
- **Some chains can't be included.** Mad Mex's terms forbid data mining and copying its nutrition calculator, and
  Grill'd doesn't publish per-item nutrition. See [data provenance](docs/data-provenance.md).
- **Customisation depth differs by chain.** GYG publishes the effect of extras and swaps, so most changes are exact.
  Zambrero publishes complete items only, so changes are limited to choices it publishes builds for. Every total says
  whether it is official, calculated exactly from official figures, estimated or incomplete.
- **Collection is manual where terms require it.** GYG and Zambrero prohibit scraping, so their guides are downloaded
  by hand and parsed locally ([decision 0005](docs/decisions/0005-manual-collection-where-terms-require.md)). Several
  supermarkets and liquor retailers have similar terms.

## Disclaimer

MetriMunch is an independent project and is not affiliated with, or endorsed by, any restaurant, retailer or brand
shown. See [DATA_NOTICE.md](DATA_NOTICE.md).

## Licence

Source code is released under the [MIT licence](LICENSE). Data is not; see [DATA_NOTICE.md](DATA_NOTICE.md).
