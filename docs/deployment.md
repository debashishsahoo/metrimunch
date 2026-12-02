# Deployment

MetriMunch runs on **Vercel Hobby** (the web app) and **Supabase Free** (database, auth), with the scheduled jobs on
GitHub Actions. Both free plans are for non-commercial use, which this is. Steps marked **you** need your accounts or
secrets; nothing here asks you to paste a secret into a chat.

## 1. Merge the phase branches (you)

Phases 2 to 10 are stacked pull requests (#1 → #9). Merge them into `main` in order, oldest first, so each one's base
is already merged. Vercel deploys `main`.

## 2. Create the Supabase project

The hosted project is `jpknumuzqfhdfxvunpfj`, on the Free plan in **Sydney (ap-southeast-2)**. To set one up from
scratch (the password prompt is yours; keep it in your password manager):

```bash
npx supabase login
```

```bash
npx supabase projects create metrimunch --org-id <org-id> --region ap-southeast-2
```

```bash
npx supabase link --project-ref <project-ref>
```

Then apply the schema (it never loads the sample data, which only exists for local development) and the hosted
auth settings:

```bash
npx supabase db push
```

```bash
npx supabase config push
```

`config push` sends `supabase/config.jsonc` with its `remotes.production` block on top, which sets the Site URL and
redirect to the live address and keeps Supabase's hosted defaults where the local setup differs (email confirmation,
MFA, pooler sizes). Run `npx supabase config diff` first; it should show only what you mean to change.

Sign-in emails go through Resend (free tier), from `noreply@metrimunch.com`: Supabase's built-in sender only
delivers to the project's own team. Add the domain in Resend, put the records it shows into the domain's DNS, and
once Resend says it's verified, push with the key in your shell (it prompts and never stores it):

```bash
read -rs 'RESEND_API_KEY?Resend API key: ' && export RESEND_API_KEY && npx supabase config push
```

Google sign-in is optional, under **Authentication → Providers** in the dashboard.

## 3. Load the data

From the repository, with the downloads in `ingestion/downloads/` (captured as described in `ingestion.md`):

```bash
ingestion/scripts/load-production.sh
```

It asks for the database password (never echoed or saved), builds the pooler connection string from the linked
project, and loads every restaurant guide and ordering snapshot, the Open Food Facts list (about five minutes) and the
retailer price sheets, then registers every source. Each step can be re-run safely.

## 4. Create the Vercel project

```bash
npx vercel project add metrimunch
```

```bash
npx vercel link --yes --project metrimunch
```

Add the two public values for Production, Preview and Development (each command prompts for the value):

```bash
npx vercel env add VITE_SUPABASE_URL production
```

```bash
npx vercel env add VITE_SUPABASE_PUBLISHABLE_KEY production
```

Both are public by design (row-level security decides what they can reach). Never add the service-role or secret key.
Connect the GitHub repository (`npx vercel git connect`) so `main` deploys on merge; `vercel.json` sets the build,
output folder and security headers.

The site is at <https://metrimunch.com> (`metrimunch.vercel.app` also works). The domain is attached with
`npx vercel domains add metrimunch.com metrimunch` (and the same for `www`), and `npx vercel domains verify
metrimunch.com` lists the DNS records to add at the registrar.

## 5. Turn on the scheduled jobs

The weekly keep-alive reads two public values:

```bash
gh variable set SUPABASE_URL --body "https://<project-ref>.supabase.co"
```

```bash
gh variable set SUPABASE_PUBLISHABLE_KEY --body "<publishable key>"
```

The data refresh needs the pooler connection string with the password, as a secret (**you**; it prompts, so it never
appears in your shell history):

```bash
gh secret set METRIMUNCH_DATABASE_URL
```

Run **Data refresh** once from the Actions tab to check it; the admin page then shows the check.

## 6. Make yourself an admin (you)

Sign in once on the live site, then:

```bash
npx supabase db query --remote "update auth.users set raw_app_meta_data = raw_app_meta_data || '{\"role\":\"admin\"}' where email = '<your email>'"
```

Sign out and in again; **You → Manage data** opens the admin page.

## 7. Check the live site

```bash
APP_URL=https://metrimunch.com npm run check:pwa -w apps/web
```

```bash
APP_URL=https://metrimunch.com npm run check:a11y -w apps/web
```

Then by hand: sign in with a magic link, log something as a guest and see it move into the account, open a Subway sub
and customise it, run the optimiser, and check the response headers include the Content-Security-Policy.

## If a chain asks for its data to be removed

```bash
python -m metrimunch_ingest withdraw subway-nutrition-guide --reason "Removal requested by Subway on <date>"
```

Its items stop showing straight away and its schedule pauses; nothing is deleted (decision 0009).
