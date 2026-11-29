# 0003. Exclusive-arc foreign keys for nutrition and prices

Date: 2026-11-29. Status: accepted.

## Context

Nutrition can belong to a packaged product, an official restaurant build, a modifier option or a reference food.
Prices can belong to a product pack, a restaurant item or a modifier option. Common alternatives:

- A polymorphic pair (`subject_type`, `subject_id`): no foreign key, so the database can't stop orphans.
- A separate nutrition table per subject type: duplicates the same columns and validation four times.
- A supertype table that every subject inherits from: adds a join to every query.

## Decision

One table per fact type, with one nullable foreign key per possible subject and
`CHECK (num_nonnulls(...) = 1)`. A generated `subject_id` column gives a single indexable key.

## Consequences

- Real foreign keys with cascade rules; the database guarantees each row has exactly one valid subject.
- Adding a new kind of subject is one migration: a column, a foreign key and a widened check.
- Queries filter on the specific column (`product_id = …`), which reads clearly.
