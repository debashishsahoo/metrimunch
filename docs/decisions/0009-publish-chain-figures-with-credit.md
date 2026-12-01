# 0009. Publish chain nutrition figures with credit, and remove on request

Date: 2026-12-01. Status: accepted.

## Context

Guzman y Gomez, Zambrero and Subway publish nutrition guides for the public, but their website terms restrict copying
or republishing their content (GYG cl. 5.2(g), Zambrero cl. 8.4(e) and 9.2, Subway section 6). The guides are
collected by hand (decision 0005); whether to show the figures on a public site was left to the owner before launch.

Open Food Facts data is open (ODbL) and published with its required credit.

## Decision

The public site shows all three chains' figures, each one:

- credited to the chain's own published guide, with a link to the document, its date and a note that MetriMunch isn't
  affiliated with or endorsed by the chain;
- marked "Official" only where it is the chain's printed value, with every derived or estimated change labelled.

If a chain asks for its data to be removed, it's taken down the same day with
`python -m metrimunch_ingest withdraw <source> --reason "<why>"`: its items stop showing, its schedule pauses, and the
history is kept for audit. Requests can be made through the repository's issues.

## Consequences

- The headline features (customising and optimising real orders) work on real data from launch.
- The owner accepts that the chains' terms restrict this, and that a chain may ask for removal at any time.
- Zambrero invites permission requests (cl. 9.2); asking is still worthwhile and would remove the doubt for that chain.
