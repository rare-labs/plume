# Plume

Public, traceable estimates of the electricity used to load Québec homepages and a small basket of interior pages.

The number used to compare organizations is the **median transferred bytes** of that basket, multiplied by a visit scenario taken from the origin’s **CrUX Canada rank**. It is not a measured audience, and it is not a demand-response claim.

## Run

```bash
npm install
npm test
npm run dev
```

The map is at http://127.0.0.1:4731/

## Checks

Each runs as its own required job in `.github/workflows/ci.yml`.

```bash
npm run typecheck   # astro check, 0 errors
npm run lint        # eslint . && prettier --check . (npm run format to fix)
npm test            # node --test "test/**/*.test.mjs"
npm run schema      # data/public/results.json and data/sites.json against data/schema/
npm run build
npx playwright install chromium
npm run e2e         # Playwright, serves the built dist/ with astro preview on port 4817
npm run a11y        # axe on / and /sites/bombardier against e2e/a11y-baseline.json
npx lhci autorun    # Lighthouse on dist/, budgets warn only
```

`npm run e2e` and `npm run a11y` need `npm run build` first. The a11y job fails only on serious or critical violations missing from `e2e/a11y-baseline.json`. After fixing one, regenerate the baseline with `UPDATE_A11Y_BASELINE=1 npx playwright test e2e/a11y.spec.ts --workers=1`.

## Re-measure

```bash
npm run measure
```

`measure/crawl.mjs` loads each homepage and up to four same-site pages (a sitemap sample seeded by the site and the UTC month, keeping only same-site pages that answer 200 HTML, with navigation links filling any shortfall) with the Plume Page Load v1 protocol: desktop and mobile, three passes each, throttled network, scroll, network quiet. [METHODS.md](METHODS.md) defines every constant. Options: `--site=slug[,slug]`, `--extra=4`, `--profile=desktop|mobile|both`, `--passes=3`, `--ua=chrome|plumebot`, `--concurrency=1`, `--reuse-basket`. Set `CHROME_PATH` if Chrome is not at `/usr/bin/google-chrome`, and `PLUME_REGION` to label where the run happened. `npm run measure` then runs `measure/lighthouse.mjs` (Lighthouse 12.8.2, desktop, same DevTools network, 30 s cut-off and PlumeBot user agent) and `measure/compute.mjs`. Compute runs [CO2.js 0.19.0](https://github.com/thegreenwebfoundation/co2.js/releases/tag/v0.19.0), Sustainable Web Design v4. The avoidable share is the median of Lighthouse `wastedBytes` over the audit list in METHODS.md, divided by the PLv1 desktop median. When the two totals differ by more than 20 %, the share is withheld. `node measure/apply-avoidable.mjs` writes that block into the existing `results.json` without redoing the crawl.

`node measure/fix-report.mjs --site=radio-canada --measure` prints a fix report for that site's homepage and does not write `results.json`. It runs three Lighthouse navigations and keeps the per-resource median. Before that match, and before the dedupe, a query parameter that changes between loads is removed: `gtm`, `cb`, `_`, `ts`, `bust`, a `v` value that is a hex hash, and a timestamp value. `id` and a dotted version such as `v=2.9.441` stay, so two `gtm` tokens on the same tag are one resource. An item seen in fewer than two of those passes is marked. It ranks the wasted-byte items (unused JavaScript and CSS, image formats, and the other audits named in METHODS.md), lists cache-lifetime items apart from that ranking, and lists the largest resources. The printed line sum counts every audit. The modelled impact uses the deduped basis: the largest wasted-byte figure for each resource URL, capped at the page total. Each byte figure is `{value, status, source}`. The yearly figure uses the same CO2.js model as the rest of the result and is labelled attributional: it is not a claim that fewer bytes save that energy (Mytton, Lundén and Malmodin, 2024). The printed kilowatt-hours and tonnes are two significant figures; the report object keeps the full value. Set `PLUME_FIX_LLM=1` and `XAI_API_KEY` to append a Grok note (`PLUME_FIX_MODEL`, default `grok-4`). Without those, the report is deterministic. `--lhr=file.json` reads a saved Lighthouse result, or a file with a `passes` array, instead of measuring.

`node measure/discovery.mjs` reads the newest Chrome UX Report country file for Canada (the BigQuery-free CSV published by [InternetHealthReport/crux-top-lists-country](https://github.com/InternetHealthReport/crux-top-lists-country/tree/main/data/country/ca); the October 2026 file is `202610.csv.gz`). It keeps `https` origins on `.ca` or `.quebec`, a hostname label that is a Québec place, or an origin listed in `data/discovery/allowlist.json`, and drops origins already in `data/sites.json`. The file has two lists. Québec is only an origin with a documented signal: `.qc.ca` or `.quebec`, a Québec place label, homepage `html lang` of `fr` or `fr-CA`, or a QC address or an H, G, or J postal code in the homepage or JSON-LD. Canada is every other `.ca` origin. Each homepage is loaded three times as PlumeBot, stopped at the load event, with robots.txt respected and no scroll, and the score uses the median. A page whose passes disagree by more than 20% is left out. The modelled score is the visit estimate at the centre of the CrUX rank bracket times those bytes. The organization name is filled only when that page states a `legalName` or a corporation number that matches exactly one active federal corporation in the Corporations Canada open data. Otherwise it stays unknown. The top 50 of each list are written to `data/discovery/candidates-YYYY-MM.json` and are not shown on the site. `.github/workflows/discovery.yml` runs that on the 1st of the month at 12:00 UTC, and on demand, then opens or updates a pull request. If it cannot open one, the candidates file is still uploaded as an artifact.

`.github/workflows/nightly-crawl.yml` runs that crawl every night at 08:00 UTC (3:00 AM EST, 4:00 AM EDT; GitHub cron does not follow daylight saving) and on demand. `measure/compute.mjs` rewrites `results.json` from that run. Each run is inserted into `plume_private.runs` and `plume_private.page_measurements`; those tables reject updates and deletes, so a run is appended and never overwritten. The job reads `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`. A scheduled run and a run started by hand fail before the crawl when either secret is missing. A local run can pass `--no-history` to crawl without appending; that flag is refused on the workflow. On success the job commits only `data/public/results.json` on `data/nightly-YYYY-MM-DD` and opens or updates one pull request into `main`. It does not push to `main`. An older open `data/nightly-*` pull request is closed as superseded. The body is a per-organization table (Wh/visit, grade, basket seed, pages added or removed) and flags a row whose Wh/visit moves by more than 25% or whose grade changes. The pull request gets the label `data-flagged` or `data-clean`. If the repository secret `DATA_PR_TOKEN` is set (a fine-grained personal access token or a GitHub App token with Contents and Pull requests write on this repository; Issues write as well if the two labels do not already exist), the job uses it to open the pull request so the checks run. If it is absent, the job runs the schema check and the unit tests itself, opens the pull request with the default token, and says in the body that the remaining checks have to be started by hand. A push or a pull request that cannot be opened fails the job. The workflow can be started by hand with the `dry_run` input: that checks the secrets, prints the pull request body, and does not crawl. `node measure/nightly.mjs --dry-run` does the same check locally.

- Device electricity uses Electricity Maps 2025 zone `CA-QC` shipped inside that CO2.js release (41 g/kWh).
- A server uses that same factor only when the origin is confirmed in Québec and the response is not a CDN. Otherwise the server and the network stay on the model’s global factor. Manufacturing always stays global. That is CO2.js’s own split.
- CrUX ranks are the Canada list for October 2026. A top-1,000 origin is weighted at 5 million first visits a month. Each coarser bucket is weighted by `1000 / rank`. The anchor only sets the scale. The order is median bytes times `1 / rank`.
- Dollars are a comparable tariff: CloudFront list price for the bytes, and Hydro-Québec Rate M on hosting electricity only for a confirmed Québec server. Visitor device electricity is priced at Rate D. These are not invoices.

The breakdown of why a page is heavy, and the history of daily runs, stay off the public pages.

## Deploy

The site is a static Astro build. Connect the GitHub repository to Vercel. Measurement history belongs in Supabase, written by the measure job with a service-role key that is never shipped to the browser. The Supabase project is not linked in this environment yet.

### Database migrations

`supabase/migrations/` holds every migration applied to the Supabase project, under the version it was applied with. `supabase/applied-migrations.json` is a snapshot of the project's applied history (version, name, hash of the SQL). `npm run migrations` fails when the two disagree. A migration newer than the latest applied one is reported as pending. `20261201080000_append_only_runs` is pending until it is applied; do not apply it from CI.

- With `SUPABASE_ACCESS_TOKEN` and `SUPABASE_PROJECT_REF` set, the check also compares against the live project. In CI they come from repository secrets of the same names. Without them, the check uses the snapshot only.
- After applying migrations, refresh the snapshot with `SUPABASE_ACCESS_TOKEN=… SUPABASE_PROJECT_REF=… node scripts/migrations.mjs --write-manifest` and commit it.
- The admin email seeded by `20261130202226_admin_page_access` is replaced by `'<admin-email>'` in this public repo. The check treats any quoted email as that placeholder.
- `node measure/raw-to-sql.mjs data/raw/crawl-plv1.json > raw-crawl.sql` writes an insert into `plume_private.raw_crawls`. Run it with the service role.

## Open

- Daily median of several passes, so a single twitch is not called an improvement.
- A company sharing pageviews by template, which replaces the CrUX scenario for that organization.
- French.
- Workflows and chatbots, as their own units, not as extra web pages.
