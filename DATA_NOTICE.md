# Data notice

MetriMunch is an independent personal project. It is not affiliated with, or endorsed by, any restaurant,
retailer, manufacturer or brand that appears in it. Product and brand names are used only to identify the items
they describe.

## What the MIT licence does and doesn't cover

The [MIT licence](LICENSE) covers this repository's **source code**. It does not grant any rights to:

- nutrition information, prices, menus or product details collected from third-party sources;
- the source documents those values come from (for example, restaurant nutrition PDFs);
- trade marks, logos or product imagery belonging to the businesses represented.

Source documents are never committed to this repository. The database stores the extracted facts together with a
citation (URL, document date and a SHA-256 hash of the document) so each value can be traced back to its origin.

## Third-party databases

When data from these sources is used, it is stored separately, attributed, and handled under the source's licence:

| Source                                                                                                                     | Licence                                            | Obligations                                                                      |
| -------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- | -------------------------------------------------------------------------------- |
| [Open Food Facts](https://world.openfoodfacts.org)                                                                         | Open Database Licence (ODbL)                       | Attribution; databases derived from it must be shared under the ODbL             |
| [Australian Food Composition Database](https://www.foodstandards.gov.au/science-data/food-nutrient-databases/afcd) (FSANZ) | FSANZ data user licence (based on CC BY-SA 3.0 AU) | Attribution to Food Standards Australia New Zealand; share-alike for adaptations |

## Accuracy

Values are shown with their verification status (official, derived, manually collected, estimated or unavailable)
and the date they were last checked. Restaurants change recipes and prices vary by store, channel and time. Always
check with the business if accuracy matters to you, for example for allergies or medical diets.

The sample data in `supabase/seed/` is invented for local development, describes no real product and is flagged
`is_sample` in the database.
