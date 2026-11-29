# 0004. Local-first guests instead of anonymous auth

Date: 2026-11-29. Status: accepted.

## Context

People must be able to browse, calculate and try the diary without an account, and only be asked to sign up when
they want to keep their data. Supabase supports anonymous sign-ins, which would let guests use the same tables.

## Decision

Guests keep their diary and saved meals in IndexedDB on their device. When they sign up, the app uploads that data
with upserts keyed on client-generated UUIDs, so a retried migration never duplicates anything. Anonymous sign-ins
stay disabled.

## Consequences

- No database row is created for each casual visitor, which matters on the 500 MB free tier and avoids needing a
  CAPTCHA against sign-up abuse.
- Guest data is validated twice, by Zod on load and by database constraints on upload.
- Guest data lives only on one device until sign-up, and the UI says so.
