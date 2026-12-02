# Development

## Setup

1. Install Node.js 24 or later and a Docker-compatible runtime (OrbStack is lightweight on macOS).
2. Install dependencies with `npm install`. This includes the Supabase CLI.
3. Start the local stack with `npm run db:start`. It applies every migration and loads the sample seed.
4. Copy `.env.example` to `apps/web/.env.local` and set the URL and publishable key printed by
   `npx supabase status`.
5. Start the app with `npm run dev`, then open http://localhost:5180.

## Everyday commands

| Command                                                 | What it does                                                          |
| ------------------------------------------------------- | --------------------------------------------------------------------- |
| `npm run dev`                                           | Vite dev server for the web app                                       |
| `npm test`                                              | Unit and component tests (Vitest) in every workspace                  |
| `npm run db:test`                                       | pgTAP database tests against the local stack                          |
| `npm run db:reset`                                      | Rebuild the local database from migrations and the sample seed        |
| `npm run db:types`                                      | Regenerate `apps/web/src/lib/database.types.ts` after a schema change |
| `npm run lint` / `npm run typecheck` / `npm run format` | Static checks and formatting                                          |
| `npm run build`                                         | Type-check and build the web app                                      |

## Changing the schema

1. Add a new migration with `npx supabase migration new <name>`. Never edit a migration that has reached
   production.
2. Run `npm run db:reset`, then `npm run db:test`.
3. Run `npm run db:types` and commit the regenerated types with the migration.
4. Any new table must enable RLS and state its grants explicitly. The security baseline test fails otherwise.

## Ingestion

```bash
cd ingestion && python3 -m venv .venv && .venv/bin/pip install -e ".[dev]"
```

```bash
.venv/bin/ruff check . && .venv/bin/mypy metrimunch_ingest && .venv/bin/pytest
```

`pytest` includes database tests, which need the local stack running; they skip otherwise. See
[ingestion.md](ingestion.md) for loading real documents.

## Sample data

`supabase/seed/` contains invented fixtures for local development. Every row is flagged `is_sample`, the source
type `sample_fixture` is tied to that flag by a check constraint, and the UI shows a "Sample data" badge. The seed
runs only on `supabase db reset` locally and is never applied to production.

## Signing in locally

Magic-link emails are captured by Mailpit at http://127.0.0.1:54324. Google sign-in needs OAuth credentials and is
disabled locally; it is configured on the hosted project.

## Becoming an admin locally

The admin page (`/admin`) and the data it shows are limited to accounts whose `app_metadata.role` is `admin`. Only the
service role can set that, so it's done in the database. Sign in once, then:

```bash
psql postgresql://postgres:postgres@127.0.0.1:54322/postgres -c "update auth.users set raw_app_meta_data = raw_app_meta_data || '{\"role\":\"admin\"}' where email = 'you@example.com'"
```

Sign out and in again so the new role is in your session.

## Checking the built app

The service worker only runs in a production build. With the local database running and data loaded:

```bash
npm run build -w apps/web
```

```bash
npm run preview -w apps/web -- --port 5181
```

Then, in another terminal:

```bash
npm run check:pwa -w apps/web
```

```bash
npm run check:a11y -w apps/web
```

Both drive Google Chrome headlessly with a throwaway profile (set `CHROME_PATH` if it isn't in `/Applications`). The
embedded browser in some editors blocks service workers from reaching other origins, so test offline behaviour in a
real browser.

App icons are rendered from `public/favicon.svg` with `npm run icons -w apps/web` (needs `rsvg-convert`). The PNGs are
committed.

`npm audit` reports moderate advisories in Workbox's build-time file matching (`glob`, `minimatch`). They only affect
the build reading our own files; the shipped app has none (`npm audit --omit=dev` is clean).

## Scheduled jobs

| Workflow        | Runs                | Needs                                                                 |
| --------------- | ------------------- | --------------------------------------------------------------------- |
| `sync.yml`      | monthly, or by hand | secret `METRIMUNCH_DATABASE_URL` (production connection string)       |
| `keepalive.yml` | weekly              | variables `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` (both public) |

Until those are set, both jobs log a notice and do nothing.

## Conventions

- TypeScript `strict`, ESLint (typescript-eslint strict, type-checked), Prettier. CI fails on lint errors and
  unformatted files.
- Money is integer cents; nutrition values keep full precision and are only rounded for display.
- Comments explain why, not what.
- Commits follow Conventional Commits (`feat:`, `fix:`, `test:`, `docs:`, `chore:`).
