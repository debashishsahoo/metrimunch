# 0006: Customised totals start from a published build

## Context

Restaurants publish nutrition for whole builds (a chicken bowl, a beef bowl) and, sometimes, for individual changes
(extra chicken, swap white rice for brown). They rarely publish everything needed to build a meal from ingredients, and
they never publish the effect of leaving something out.

## Decision

A customised total starts from the published build closest to the order and applies only differences that can be
worked out from published figures: an option's published change, or the difference between two published builds.
Each term carries a status, and the total takes the weakest one. A change with no published basis is still allowed
(it can change the price), but the nutrition total is marked incomplete and not shown as a number.

Building meals bottom-up from ingredient values was rejected: it needs portion data most chains don't publish, and
the sum of parts rarely matches the published build, so the standard order would disagree with the restaurant's own
figure.

## Consequences

- The standard order always shows exactly the restaurant's published numbers.
- Customisation depth follows what each chain publishes, and the app says so instead of guessing.
- The optimiser (Phase 5) only considers changes whose nutrition is known, so it can't recommend an order on the
  strength of a missing value.
