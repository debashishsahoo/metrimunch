# 0001. Domain logic in a framework-free package

Date: 2026-11-29. Status: accepted.

## Context

Nutrition maths, value-for-money metrics, restaurant customisation and the meal optimiser are the parts of
MetriMunch that must be right. They are needed in the browser (instant feedback, offline use) and in a scheduled
script that precomputes popular optimiser results.

## Decision

Put all of it in `packages/core`: plain TypeScript functions with no React, Supabase or DOM dependencies. The web
app imports it directly; the precompute script will too.

## Consequences

- One implementation, tested once, used everywhere. No risk of client and server disagreeing on a calculation.
- Tests are fast and need no database or browser.
- The package can't fetch data itself. Callers load data and pass it in, which keeps the functions deterministic.
