# 0002. No custom API server

Date: 2026-11-29. Status: accepted.

## Context

The app mostly reads a public catalog and lets signed-in users manage their own rows. A separate API server would
add hosting, cost and another place for authorisation bugs.

## Decision

The browser talks to Supabase's auto-generated API with the publishable key. Authorisation is enforced in
Postgres with row-level security, column-level grants and composite foreign keys. Views use
`security_invoker = true` so they respect the caller's permissions. Privileged writes happen only in the ingestion
job, which runs in GitHub Actions with the secret key. The one exception planned is a small Edge Function that lets
an admin trigger a sync (Phase 7).

## Consequences

- Authorisation rules live next to the data and are tested with pgTAP.
- Complex reads will need SQL views or functions rather than server code.
- The schema becomes the API contract, so migrations need care. Generated types catch breaking changes at build
  time.
