# Data provenance and verification

## Verification statuses

Every nutrition value, price and diary snapshot carries one of these statuses:

| Status               | Meaning                                                   | Example                                          |
| -------------------- | --------------------------------------------------------- | ------------------------------------------------ |
| `official`           | Published by the restaurant, retailer or manufacturer     | A row in a chain's nutrition PDF                 |
| `official_derived`   | Exact arithmetic on official values; the method is stored | Swap delta = (pork bowl) − (chicken bowl)        |
| `manually_verified`  | Checked by hand against the official source               | A manufacturer panel transcribed and re-checked  |
| `third_party`        | From another database                                     | Open Food Facts                                  |
| `manually_collected` | Recorded by hand from a named store, listing or receipt   | A shelf price in a given suburb on a given date  |
| `estimated`          | Uses an assumption; the method is stored and shown        | Removing an ingredient using its "extra" portion |
| `unverified`         | Collected but not yet checked                             | Staged records awaiting review                   |

When a subject has several current sources, `preferred_nutrition_profiles` picks the most trustworthy one first
(official, derived, manually verified, third party, manually collected, estimated, unverified), then the most
recent.

## What every value records

- The source document: URL, the effective date stated in the document, retrieval time and SHA-256 hash.
- Where in the document it was read (`source_locator`) and the values exactly as printed (`source_values`).
- When it was collected and last verified.
- For prices: vendor, store location, ordering channel, promotion flag, and the period it was observed.

## Source access review

Each source in `sources` records how it may be accessed: its terms URL and review date, the robots.txt check, the
access method, and an `access_allowed` flag. Automated collection is refused unless that flag is set, and the
database refuses `access_allowed` for an automated method until the terms have been reviewed. Where a retailer's
terms prohibit automated access, its data is collected manually or not at all.

Current decisions:

| Source                          | Terms                                                                                                    | Decision                                                                                                       |
| ------------------------------- | -------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Guzman y Gomez                  | cl. 5.2(g) prohibits scraping or extracting information with software                                    | Guide downloaded by hand; store prices captured from the ordering page in a browser (decision 0010)            |
| Zambrero                        | cl. 8.4(e) doesn't authorise systematic downloading or scraping                                          | Guide downloaded by hand; store prices read off the ordering site and entered as a sheet (decision 0010)       |
| ALDI                            | Prohibits access by automated means                                                                      | Manual only                                                                                                    |
| Woolworths, Coles, Dan Murphy's | Restrict copying and automated access                                                                    | Shelf prices for the curated list read from public search and product pages, one at a time (decision 0010)     |
| Subway (AU)                     | Section 6 prohibits robots and scrapers, and copying or republishing content                             | Guide downloaded by hand; store prices read from its ordering pages in a browser (decision 0010)               |
| Mad Mex                         | cl. 7.1(c) prohibits data mining; content may not be copied or reproduced                                | Calculator values captured from the page in a browser (decision 0010); prices once a CBD store is trading      |
| Grill'd                         | Content may not be stored in any electronic retrieval system                                             | Ordering app read in a browser for one restaurant: nutrition per item and bun, prices, add-ons (decision 0010) |
| Open Food Facts                 | Open Database License: attribution and share-alike; API limits 15 product reads and 10 searches a minute | Automated: a curated list of barcodes, read politely; stored as `third_party` with each product's page cited   |

Open Food Facts data is crowd-sourced, so it's marked third-party everywhere it appears, checked by the same validation
rules as official sources, and credited on every page that uses it. Under the ODbL, the Open Food Facts-derived part
of MetriMunch's catalogue is available under the same licence. Product photos (CC BY-SA, with separate trademark
rights) aren't used.

## Validation

The database rejects structurally impossible values: negative absolute amounts, sugars above carbohydrate,
saturated fat above total fat, per-100 g macros above 100 g, per-100 g energy above 3,800 kJ, and estimates without
a stated method. The ingestion pipeline adds softer checks that send records to human review instead of
rejecting them, such as kJ and kcal disagreeing, energy not matching macronutrients, and prices moving sharply.
