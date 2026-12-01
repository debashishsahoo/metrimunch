# 0010. Collect store prices and Mad Mex's calculator data, with credit

Date: 2026-12-01. Status: accepted.

## Context

Decision 0005 kept collection manual wherever a site's terms restrict copying or automated access, and decision 0009
published the chains' guide figures with credit. That left no real prices at all, and no Mad Mex data: Mad Mex
publishes nutrition only through its online calculator, and the chains and retailers publish prices only on their
ordering and shopping sites, whose terms restrict copying (GYG cl. 5.2(g), Zambrero cl. 8.4(e), Subway section 6, Mad
Mex cl. 7.1(c), Woolworths, Coles and Dan Murphy's terms of use).

The owner decided that, for this non-commercial project, real prices and Mad Mex's figures matter more than strict
adherence to those clauses, provided everything is credited and can be withdrawn.

## Decision

Collect, for one reference area (Melbourne CBD, or the nearest store the site offers):

- each chain's menu prices from its own ordering site, for one named store and pickup;
- Mad Mex's ingredient values from its Nutritional Calculator;
- shelf prices for the curated grocery and drink list from Woolworths, Coles and Dan Murphy's websites.

How, and the limits that still hold:

- In a browser, as a person would: the page that's already open (GYG, Mad Mex), the store's own menu and product
  pages a second apart (Subway), or one public search at a time (supermarkets). Capture scripts live in
  `ingestion/capture/` so each collection can be repeated and checked.
- Never: signing in, placing an order, solving a CAPTCHA, getting past a bot check or block, calling a site's internal
  data services directly, or disguising who's asking. If a site won't show something to a normal browser, it isn't
  collected (Mad Mex's store list, for example).
- At most monthly, and only the curated items.
- Every price is stored with its store, channel, date and the source's credit, and shown with them. Prices read off
  the seller's own site are `official`.
- A seller who asks is withdrawn the same day with `python -m metrimunch_ingest withdraw <source>`.

## Consequences

- The calculator, value metrics and optimiser work with real Melbourne prices from launch.
- The owner accepts the risk that comes with breaching those terms, and that any seller may ask for removal.
- Prices are for one area and one store per chain; other areas need their own captures.
- Grill'd stays uncollected: it publishes no per-item nutrition at all.
