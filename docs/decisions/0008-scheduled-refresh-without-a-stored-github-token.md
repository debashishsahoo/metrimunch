# 0008: The scheduled refresh, and refresh requests without a stored GitHub token

## Context

Sources need refreshing on a schedule (monthly by default) and on demand from the admin page. The plan was a
Supabase Edge Function that triggers the GitHub workflow, which would mean storing a GitHub token with workflow
permissions as a Supabase secret.

Both current sources (GYG and Zambrero) forbid automated collection, so for them "refresh" means "remind someone to
download the new guide", not "fetch it".

## Decision

- **A daily GitHub Actions job** (`sync.yml`) runs `metrimunch-ingest sync`. Each source still refreshes only on its
  own interval in `sync_schedules`; checking daily is cheap and means requests are picked up within a day.
- **Refresh requests are rows**, not workflow triggers. The admin page adds a row to `refresh_requests`; the next daily
  check treats that source as due. The only credential involved is the database secret GitHub Actions already holds,
  and nothing outside GitHub can start a workflow.
- **Each source is handled by its access decision.** Automated sources run their collector with polite retries (no
  retry on 403, 429 or a CAPTCHA). Manual sources get a "manual refresh due" item in the review queue and a GitHub
  issue with the exact command to run; both close themselves when that run finishes.
- **Every check is recorded** in `sync_checks`, so the admin page can say when the schedule has stopped. GitHub pauses
  scheduled workflows after 60 days without repository activity, and this is the only way to notice.

## Consequences

- An admin request can take up to a day. When it can't wait, `gh workflow run sync.yml -f source=<slug> -f force=true`
  runs it immediately.
- No Edge Function, and no long-lived GitHub token stored outside GitHub.
- A weekly keep-alive (`keepalive.yml`) stops the free Supabase project pausing, even if the sync is switched off.
