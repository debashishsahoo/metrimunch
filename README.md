# MetriMunch

Nutrition and prices for Australian takeaway, groceries and drinks, in one place.

**Live at [metrimunch.com](https://metrimunch.com)**

![Building a GYG Burrito Bowl with extra chicken and lettuce instead of rice: 575 kcal, 66 g protein, $18.30](docs/screenshots/bowl-desktop.png)

I wanted to know things like "how do I get 60 g of protein at GYG without going over 600 calories, and what will it
cost?" Calorie apps know the macros but not the price, delivery apps know the price but not the macros, and neither
lets you change the order the way the counter does. So I built this.

You pick a restaurant and an item, then change it the way its ordering app lets you: swap the filling, add a second
serve of chicken, leave out the rice. The calories, protein and price update as you go, using the chain's own
nutrition guide and the price at a real Melbourne store.

<p align="center">
  <img src="docs/screenshots/home-phone.png" width="250" alt="Home page on a phone: the five restaurants" />
  <img src="docs/screenshots/menu-phone.png" width="250" alt="Guzman y Gomez's menu with calories, protein and price per item" />
  <img src="docs/screenshots/bowl-phone.png" width="250" alt="The customised bowl on a phone, with the running total pinned above the tab bar" />
</p>

## What it does

- **Build your order.** Every change the ordering app sells (fillings, extras, swaps, leave-outs) with its effect on
  energy, protein and price. The totals at the bottom of the screen follow you as you scroll.
- **Show the working.** Each item lists the standard build next to yours, nutrient by nutrient, with links to the
  exact guide and store menu the numbers came from. Figures are marked official, derived or estimated, and anything a
  chain doesn't publish shows as a dash, never as zero.
- **Optimise.** Ask for "the most protein under $15" or "the cheapest meal with 40 g protein" and an exact
  branch-and-bound search runs across every restaurant's menu in your browser, in milliseconds.
- **Compare and log.** Compare items per serve, per 100 g or per dollar, and keep a food diary. The diary works
  without an account and moves into one when you sign in.
- **Works offline.** It installs as an app, and pages you've opened still work without a connection.

![Standard bowl next to the customised one, nutrient by nutrient, with the sources it came from](docs/screenshots/bowl-nutrition-desktop.png)

## Where the data comes from

Every figure in the app links back to its source. Restaurant prices are from one store per chain, for pickup, and
each shows the store and the date it was checked.

| Chain                                             | Nutrition                                                                                                                                                                                   | Prices                                                                        | Loaded                 |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- | ---------------------- |
| [Guzman y Gomez](https://www.guzmanygomez.com.au) | [Allergen and Nutritional Guide](https://www.guzmanygomez.com.au/wp-content/uploads/2026/11/261029_NUTRITION_ALLERGEN_GUIDE_420X297MM.pdf), 29 Oct 2026                                     | [Online ordering](https://order.guzmanygomez.com.au), 260 Flinders St         | 76 items, 922 prices   |
| [Zambrero](https://www.zambrero.com.au)           | [Nutritional information](https://dph95f73vdxmz.cloudfront.net/uploads/ops/resources/HOM16015_Zambrero_Nutritional_AUS_New_Menu_JULY_2026_NOV_THE-DOCTORS-ORDER-LOADED-CHIPS.pdf), Nov 2026 | [Online ordering](https://www.zambrero.com.au/order-online), 103 Elizabeth St | 15 items, 666 prices   |
| [Subway](https://subway.com/en-au)                | [Nutrition guide](https://media.subway.com/dam/urn:aaid:aem:07679edc-a6f3-424c-a167-f7864b20da6e/original/as/AUS%20Nutritional%20Web%20Guide%20May%202026.pdf), May 2026                    | [Online ordering](https://order.subway.com/en-au), 339 Swanston St            | 81 items, 1,289 prices |
| [Mad Mex](https://www.madmex.com.au)              | [Nutrition calculator](https://www.madmex.com.au/nutritioncalculator/)                                                                                                                      | [Online ordering](https://order.madmex.com.au), Northland                     | 12 items, 289 prices   |
| [Grill'd](https://grilld.com.au)                  | [Online ordering](https://ordering.digital.grilld.com.au) (each burger's nutrition panel)                                                                                                   | [Online ordering](https://ordering.digital.grilld.com.au), Swanston St        | 79 items, 2,444 prices |

Groceries and drinks:

| Source                                             | What it provides                                                                                                                                                                  |
| -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Open Food Facts](https://world.openfoodfacts.org) | Nutrition for 46 Australian products by barcode, including beers and ciders. Licensed under the [ODbL](https://opendatacommons.org/licenses/odbl/1-0/) and credited on every page |
| [Woolworths](https://www.woolworths.com.au)        | 20 shelf prices                                                                                                                                                                   |
| [Coles](https://www.coles.com.au)                  | 2 shelf prices                                                                                                                                                                    |
| [Dan Murphy's](https://www.danmurphys.com.au)      | 7 shelf prices                                                                                                                                                                    |

Some changes have no published figure. GYG doesn't say what "no rice" removes, for example. For those the app works
it out from the chain's own portion data and labels the result as an estimate; the method for each chain is in
[docs/ingestion.md](docs/ingestion.md), and how each source is collected, and why, is in
[docs/data-provenance.md](docs/data-provenance.md).

## How it's built

```
apps/web          React app (the UI); reads from Supabase with a public key
packages/core     Nutrition maths, the order calculator and the optimiser, in plain TypeScript
supabase/         Postgres schema, row-level security policies and their tests
ingestion/        Python: reads the nutrition guides and ordering snapshots, checks them, loads them
```

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, TanStack Query, React Router. Installable as a PWA.
- **Backend:** Supabase (Postgres 17, Auth with email links). There's no API server: the browser reads public data
  through row-level security, and only the ingestion job can write it.
- **Ingestion:** Python with pdfplumber, Pydantic and psycopg. Each run parses a source, validates every row (energy
  adds up, sugars don't exceed carbs, and so on), stages it, and only then promotes it. Old values are closed rather
  than overwritten, so price and nutrition history is kept.
- **Hosting:** Vercel and Supabase, both on free plans. GitHub Actions runs CI on every pull request and checks once
  a month for sources that are due a refresh.

Some decisions worth reading if you're looking at the code:

- [Why the calculator and optimiser are a framework-free package](docs/decisions/0001-pure-core-package.md)
- [How a customised order's totals are worked out](docs/decisions/0006-customised-totals.md)
- [An exact optimiser that runs in the browser](docs/decisions/0007-exact-optimiser-in-the-browser.md)
- [Guest data that lives on the device until you sign in](docs/decisions/0004-local-first-guests.md)

All of them are in [docs/decisions](docs/decisions), and [docs/architecture.md](docs/architecture.md) is the place to
start for the bigger picture.

## Running it locally

You'll need Node.js 24 or later and Docker (or OrbStack) for the local Supabase stack.

```bash
npm install
```

```bash
npm run db:start
```

That prints a local API URL and key. Copy `.env.example` to `apps/web/.env.local`, fill them in, then:

```bash
npm run dev
```

The app runs at http://localhost:5180. Sign-in emails are caught locally by Mailpit at http://127.0.0.1:54324. To load
real data, see [docs/ingestion.md](docs/ingestion.md); [docs/deployment.md](docs/deployment.md) covers production.

## Tests

```bash
npm test
```

```bash
npm run db:test
```

The first runs the TypeScript tests, including checking the optimiser against brute force on random menus. The
second runs pgTAP tests against the local database: row-level security on every table, users can't see each other's
data, nutrition constraints, and price history. The Python side has its own suite (`pytest` in `ingestion/`). CI runs
all three, plus lint, type checks, a production build and a secret scan.

## Limitations

- Prices are from one Melbourne store per chain, for pickup. Other stores, and delivery apps, charge differently.
- Not every change has an official figure. Estimates are labelled, and add-ons with no published nutrition at all
  (a few Zambrero and Grill'd extras) show their price only.
- Mad Mex's tacos and Grande Melt aren't priced, because the app's versions don't match the ones in its nutrition
  calculator.
- Grocery coverage is a hand-picked list, not a whole supermarket.

## Disclaimer

MetriMunch is a personal, non-commercial project. It isn't affiliated with or endorsed by any of the restaurants or
retailers above; their names and logos belong to them, and the data is credited to them wherever it's shown. If you
represent one of them and want something changed or removed, please open an issue. See
[DATA_NOTICE.md](DATA_NOTICE.md).

The code is [MIT licensed](LICENSE). The data isn't covered by that licence.
