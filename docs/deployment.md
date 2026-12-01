# Deployment

MetriMunch runs on **Vercel Hobby** (the web app) and **Supabase Free** (database, auth), with the scheduled jobs on
GitHub Actions. Both free plans are for non-commercial use, which this is. Steps marked **you** need your accounts or
secrets; nothing here asks you to paste a secret into a chat.

## 1. Merge the phase branches (you)

Phases 2 to 10 are stacked pull requests (#1 → #9). Merge them into `main` in order, oldest first, so each one's base
is already merged. Vercel deploys `main`.

## 2. Create the Supabase project (you)

1. At [supabase.com](https://supabase.com), create a project on the Free plan in **Sydney (ap-southeast-2)**. Keep
   the database password in your password manager.
2. Apply the schema from this repository (it never loads the sample data, which only exists for local development):

   ```bash
   npx supabase login
   ```

   ```bash
   npx supabase link --project-ref <your-project-ref>
   ```

   ```bash
   npx supabase db push
   ```

3. In the dashboard, under **Authentication → URL Configuration**, set the Site URL to your Vercel address (step 4)
   and add `https://<your-vercel-address>/auth/callback` to the redirect URLs.
4. Before inviting people, set up custom SMTP under **Authentication → Emails** (Resend's free tier works): the
   built-in sender is limited to a few emails an hour. Google sign-in is optional: add an OAuth client under
   **Authentication → Providers** if you want it.

## 3. Load the data (you, in your own terminal)

The ingestion writes with the database's connection string. Use the **Session pooler** string from the dashboard
(**Connect**); it works over IPv4, which GitHub's runners need too. Put it in your shell, not in a file you commit:

```bash
read -rs METRIMUNCH_DATABASE_URL && export METRIMUNCH_DATABASE_URL
```

Then, from `ingestion/` with its virtual environment, load the three guides you downloaded and the Open Food Facts
list:

```bash
python -m metrimunch_ingest run gyg-nutrition-guide --file downloads/gyg-nutrition-261029.pdf --url "https://www.guzmanygomez.com.au/wp-content/uploads/2026/11/261029_NUTRITION_ALLERGEN_GUIDE_420X297MM.pdf" --ordering downloads/gyg-ordering-260-flinders-2026-12-01.json
```

```bash
python -m metrimunch_ingest run zambrero-nutrition-guide --file downloads/zambrero-nutrition-2026-11.pdf --url "https://dph95f73vdxmz.cloudfront.net/uploads/ops/resources/HOM16015_Zambrero_Nutritional_AUS_New_Menu_JULY_2026_NOV_THE-DOCTORS-ORDER-LOADED-CHIPS.pdf"
```

```bash
python -m metrimunch_ingest run subway-nutrition-guide --file downloads/subway-nutrition-2026-05.pdf --url "https://media.subway.com/dam/urn:aaid:aem:07679edc-a6f3-424c-a167-f7864b20da6e/original/as/AUS%20Nutritional%20Web%20Guide%20May%202026.pdf"
```

```bash
python -m metrimunch_ingest run mad-mex-nutrition-calculator --file downloads/madmex-calculator-2026-12-01.json --url "https://www.madmex.com.au/nutritioncalculator/"
```

```bash
python -m metrimunch_ingest run grilld-ordering --file downloads/grilld-ordering-swanston-street-2026-12-01.json --url "https://ordering.digital.grilld.com.au"
```

```bash
python -m metrimunch_ingest sync --source open-food-facts --force
```

Then the prices (the snapshots and sheets in `downloads/`, captured as described in `ingestion.md`):

```bash
python -m metrimunch_ingest import-ordering-prices gyg downloads/gyg-ordering-260-flinders-2026-12-01.json
```

```bash
python -m metrimunch_ingest import-ordering-prices subway downloads/subway-ordering-339-swanston-2026-12-01.json
```

```bash
python -m metrimunch_ingest import-ordering-prices grilld downloads/grilld-ordering-swanston-street-2026-12-01.json
```

```bash
python -m metrimunch_ingest import-prices downloads/zambrero-prices-103-elizabeth-2026-12-01.csv --source zambrero-ordering-prices
```

```bash
python -m metrimunch_ingest import-prices downloads/woolworths-prices-2026-12-01.csv --source woolworths-website-prices
```

```bash
python -m metrimunch_ingest import-prices downloads/coles-prices-2026-12-01.csv --source coles-website-prices
```

```bash
python -m metrimunch_ingest import-prices downloads/dan-murphys-prices-2026-12-01.csv --source dan-murphys-website-prices
```

The last one reads about 70 products politely, so it takes around five minutes.

## 4. Create the Vercel project (you)

1. At [vercel.com](https://vercel.com), import the GitHub repository. Leave the root directory as the repository
   root: `vercel.json` sets the install and build commands, the output folder and the security headers.
2. Add two environment variables for Production and Preview, from Supabase's **Project Settings → API**:
   `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`. Both are public by design (row-level security decides what
   they can reach). Never add the service-role or secret key.
3. Deploy. CI must be green on `main` first.

## 5. Turn on the scheduled jobs (you)

```bash
gh secret set METRIMUNCH_DATABASE_URL
```

(It prompts for the value, so it never appears in your shell history.) Then the two public values for the weekly
keep-alive:

```bash
gh variable set SUPABASE_URL --body "https://<your-project-ref>.supabase.co"
```

```bash
gh variable set SUPABASE_PUBLISHABLE_KEY --body "<your publishable key>"
```

Run **Data refresh** once from the Actions tab to check it; the admin page then shows the check.

## 6. Make yourself an admin (you)

Sign in once on the live site, then in Supabase's **SQL editor**:

```sql
update auth.users set raw_app_meta_data = raw_app_meta_data || '{"role":"admin"}' where email = '<your email>';
```

Sign out and in again; **You → Manage data** opens the admin page.

## 7. Check the live site

```bash
APP_URL=https://<your-vercel-address> npm run check:pwa -w apps/web
```

```bash
APP_URL=https://<your-vercel-address> npm run check:a11y -w apps/web
```

Then by hand: sign in with a magic link, log something as a guest and see it move into the account, open a Subway sub
and customise it, run the optimiser, and check the response headers include the Content-Security-Policy.

## If a chain asks for its data to be removed

```bash
python -m metrimunch_ingest withdraw subway-nutrition-guide --reason "Removal requested by Subway on <date>"
```

Its items stop showing straight away and its schedule pauses; nothing is deleted (decision 0009).
