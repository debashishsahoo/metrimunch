# 0005. Manual collection where a source's terms require it

Date: 2026-11-30. Status: accepted.

## Context

The plan was to automate collection with Playwright where permitted, including restaurant prices from online
ordering sites. Reading the terms of the first two chains changed that:

- Guzman y Gomez's terms (cl. 5.2(g)) prohibit using software to scrape or extract information from the website or
  app.
- Zambrero's general terms (cl. 8.4(e)) do not authorise systematic downloading or scraping, and cl. 9.2 invites
  requests for permission to reuse content.

## Decision

For these sources, a person downloads the published nutrition guide from the official page, as any visitor would,
and the pipeline parses the local file. No automated requests are made to their sites. Prices are recorded by hand
from a named store or the official ordering site and imported from CSV, labelled "manually collected".

Each source's access decision lives in `ingestion/metrimunch_ingest/sources.py`, with the terms URL and review
date, and is copied into the `sources` table so the app can show it.

## Consequences

- No scraping risk for these chains, at the cost of a manual step each month.
- The scheduled sync (Phase 7) will remind an admin to check for a new guide instead of fetching it.
- Republishing their nutrition figures publicly is a separate question. Both terms restrict reproducing content, so
  before the public launch the owner will decide whether to request permission (Zambrero invites it), show the
  figures only with attribution and links, or limit the public deployment.
