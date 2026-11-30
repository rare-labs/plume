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

## Re-measure

```bash
npm run measure
```

`measure/crawl.mjs` loads each homepage and up to four same-site pages (navigation, then sitemap) with the Plume Page Load v1 protocol: desktop and mobile, three passes each, throttled network, scroll, network quiet. [METHODS.md](METHODS.md) defines every constant. Options: `--site=slug[,slug]`, `--extra=4`, `--profile=desktop|mobile|both`, `--passes=3`, `--ua=chrome|plumebot`, `--concurrency=1`, `--reuse-basket`. Set `CHROME_PATH` if Chrome is not at `/usr/bin/google-chrome`, and `PLUME_REGION` to label where the run happened. `measure/compute.mjs` runs [CO2.js 0.19.0](https://github.com/thegreenwebfoundation/co2.js/releases/tag/v0.19.0), Sustainable Web Design v4.

- Device electricity uses Electricity Maps 2025 zone `CA-QC` shipped inside that CO2.js release (41 g/kWh).
- A server uses that same factor only when the origin is confirmed in Québec and the response is not a CDN. Otherwise the server and the network stay on the model’s global factor. Manufacturing always stays global. That is CO2.js’s own split.
- CrUX ranks are the Canada list for October 2026. A top-1,000 origin is weighted at 5 million first visits a month. Each coarser bucket is weighted by `1000 / rank`. The anchor only sets the scale. The order is median bytes times `1 / rank`.
- Dollars are a comparable tariff: CloudFront list price for the bytes, and Hydro-Québec Rate M on hosting electricity only for a confirmed Québec server. Visitor device electricity is priced at Rate D. These are not invoices.

The breakdown of why a page is heavy, and the history of daily runs, stay off the public pages.

## Deploy

The site is a static Astro build. Connect the GitHub repository to Vercel. Measurement history belongs in Supabase, written by the measure job with a service-role key that is never shipped to the browser. The Supabase project is not linked in this environment yet.

## Open

- Daily median of several passes, so a single twitch is not called an improvement.
- A company sharing pageviews by template, which replaces the CrUX scenario for that organization.
- French.
- Workflows and chatbots, as their own units, not as extra web pages.
