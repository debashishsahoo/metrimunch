# 0007: An exact optimiser that runs in the browser

## Context

The optimiser answers questions like "the most protein under 700 kcal" for every menu item. Each item has a few
choose-one groups (filling, heat) and up to about 15 extras, some of which can be doubled. That is millions of
possible orders per item, so trying them all is too slow, but the structure makes an exact search practical.

## Decision

- **Exact branch-and-bound, written in plain TypeScript** (`packages/core/src/optimiser/`). Choose-one combinations
  are few, so each is tried in turn, starting from the calculator's own result for it. Extras then add up
  independently, so at every step the remaining extras can only move each total within a known range. A branch is
  dropped when those ranges can't meet the limits, or can't beat the best order found so far.
- **The calculator is the single source of truth.** The search's running totals mirror it, the final answer is
  recalculated with it, and the tests compare the search against a brute-force oracle that only uses the calculator.
- **Completeness presets** stop the search from producing technically valid but silly orders, such as stripping a
  bowl to extra chicken. They are stated in plain words in the UI.
- **Changes without published nutrition are never suggested.** They stay as the build has them.
- **Ties go to the order closest to standard**, then the cheaper one, then a stable ordering, so results don't jump
  around between runs.
- **It runs in a Web Worker in the browser.** No server, no solver dependency, and it works offline.

An LP/MILP solver (for example HiGHS compiled to WebAssembly) was considered. It would add a large dependency, still
needs the same bounding logic for ratio objectives, and is harder to explain line by line.

## Precomputing results

The schema has an `optimisation_results` cache, invalidated by triggers whenever a variant's data changes. It was
intended for precomputing popular goals after each sync. Measured on the real catalogue (136 menu item sizes), a
full search across everything takes about 60 ms in the worker, and a single GYG-sized item takes 1–12 ms (22 ms with
no completeness limits). A precompute job would add a privileged script and a cache-read path for no visible gain,
so it isn't built. The table and its invalidation stay in place and tested, ready if the catalogue grows tenfold or
server-rendered result pages are needed.

## Consequences

- Results appear as people change limits, with no network round trip.
- Bumping `ENGINE_VERSION` is required whenever a change could alter results, so any future cache is never stale.
