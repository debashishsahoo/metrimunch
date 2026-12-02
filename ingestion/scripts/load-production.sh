#!/usr/bin/env bash
# Loads every downloaded source into the Supabase project this checkout is linked to
# (`npx supabase link`). Asks for the database password; it is never echoed or saved.
#
# Run from anywhere:  ingestion/scripts/load-production.sh
set -euo pipefail
cd "$(dirname "$0")/.."

pooler_file=../supabase/.temp/pooler-url
if [[ ! -f $pooler_file ]]; then
  echo "Link the project first: npx supabase link --project-ref <ref>" >&2
  exit 1
fi
read -rsp "Database password: " password
echo
encoded=$(printf %s "$password" | python3 -c 'import sys, urllib.parse; print(urllib.parse.quote(sys.stdin.read(), safe=""))')
pooler=$(cat "$pooler_file")
export METRIMUNCH_DATABASE_URL="${pooler/@/:${encoded}@}?sslmode=require"
unset password encoded

# shellcheck source=/dev/null
source .venv/bin/activate
ingest() { python -m metrimunch_ingest "$@"; }

if ! python -c 'import os, psycopg; psycopg.connect(os.environ["METRIMUNCH_DATABASE_URL"], connect_timeout=15).close()' 2>/dev/null; then
  echo "Couldn't sign in to the database. Check the password (Supabase dashboard: Project Settings > Database)." >&2
  exit 1
fi

echo "== Restaurant nutrition"
ingest run gyg-nutrition-guide --file downloads/gyg-nutrition-261029.pdf \
  --url "https://www.guzmanygomez.com.au/wp-content/uploads/2026/11/261029_NUTRITION_ALLERGEN_GUIDE_420X297MM.pdf" \
  --ordering downloads/gyg-ordering-260-flinders-2026-12-01.json
ingest run zambrero-nutrition-guide --file downloads/zambrero-nutrition-2026-11.pdf \
  --url "https://dph95f73vdxmz.cloudfront.net/uploads/ops/resources/HOM16015_Zambrero_Nutritional_AUS_New_Menu_JULY_2026_NOV_THE-DOCTORS-ORDER-LOADED-CHIPS.pdf"
ingest run subway-nutrition-guide --file downloads/subway-nutrition-2026-05.pdf \
  --url "https://media.subway.com/dam/urn:aaid:aem:07679edc-a6f3-424c-a167-f7864b20da6e/original/as/AUS%20Nutritional%20Web%20Guide%20May%202026.pdf"
ingest run mad-mex-nutrition-calculator --file downloads/madmex-calculator-2026-12-01.json \
  --url "https://www.madmex.com.au/nutritioncalculator/"
ingest run grilld-ordering --file downloads/grilld-ordering-swanston-street-2026-12-01.json \
  --url "https://ordering.digital.grilld.com.au"

echo "== Restaurant prices"
ingest import-ordering-prices gyg downloads/gyg-ordering-260-flinders-2026-12-01.json
ingest import-ordering-prices subway downloads/subway-ordering-339-swanston-2026-12-01.json
ingest import-ordering-prices grilld downloads/grilld-ordering-swanston-street-2026-12-01.json
ingest import-ordering-prices madmex downloads/madmex-ordering-northland-2026-12-02.json
ingest import-ordering-prices zambrero downloads/zambrero-ordering-103-elizabeth-2026-12-02.json

echo "== Groceries and drinks (Open Food Facts takes about five minutes)"
ingest sync --source open-food-facts --force
ingest import-prices downloads/woolworths-prices-2026-12-01.csv --source woolworths-website-prices
ingest import-prices downloads/coles-prices-2026-12-01.csv --source coles-website-prices
ingest import-prices downloads/dan-murphys-prices-2026-12-01.csv --source dan-murphys-website-prices

echo "== Registering every source (manual ones get their refresh reminders)"
ingest sync
echo "Done."
