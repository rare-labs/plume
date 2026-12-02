# How Plume measures a page: Plume Page Load v1 (PLv1)

Plume ranks organizations by the bytes a visitor's browser downloads to show their pages. Different tools give very different numbers for the same page, because each one decides differently when a page has "finished" loading. PLv1 is Plume's single, written-down answer. Every number below is exported by [`measure/protocol.mjs`](measure/protocol.mjs), and a test fails if this file and that module disagree.

## In plain English

1. Open a brand-new private browser window: no cache, no cookies, no saved storage. Never click a cookie banner.
2. Pretend to be a normal visitor on a decent connection: 10 Mbit/s down, 5 Mbit/s up, 40 ms latency. The computer's speed is not slowed down.
3. Load the page and wait until the browser's `load` event fires. Then wait until nothing but video or audio has been downloading for 2 seconds. Stop waiting at 20 seconds from the start, whatever happens.
4. Scroll down one screen every 0.3 seconds, up to 20 screens, the way a reader would. Images that only load when you scroll down now load.
5. Wait again for 2 quiet seconds, but no more than 10 more seconds, and never past 30 seconds from the start.
6. Add up every byte that arrived for every request that started before the stop, including requests that were still downloading, failed or were cancelled. Bytes embedded in the page itself (`data:` URLs) do not travel over the network and are not counted.
7. Do this 3 times per page and keep the middle value. If the 3 runs disagree by more than 15 %, do 2 more and keep the middle of 5, and mark the page "unstable".
8. Do all of this twice: once as a desktop screen (this sets the rank) and once as a phone.

A site's number is the middle value of its pages: the homepage plus up to four interior pages. Those interior pages are a sample of the sitemap, drawn again the same way every night of a month. A site with no sitemap uses pages linked from its navigation instead.

## Constants

| Constant                             | Value                                                                                                                     | Meaning                                                                                           |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `PROTOCOL`                           | `PLv1`                                                                                                                    | Version written into every result. Bump it when any value below changes.                          |
| `PROFILES.desktop.width`             | `1350`                                                                                                                    | Desktop viewport width, CSS pixels.                                                               |
| `PROFILES.desktop.height`            | `940`                                                                                                                     | Desktop viewport height.                                                                          |
| `PROFILES.desktop.deviceScaleFactor` | `1`                                                                                                                       | Desktop device pixel ratio.                                                                       |
| `PROFILES.desktop.mobile`            | `false`                                                                                                                   | Desktop is not emulated as a phone.                                                               |
| `PROFILES.mobile.width`              | `412`                                                                                                                     | Phone viewport width.                                                                             |
| `PROFILES.mobile.height`             | `823`                                                                                                                     | Phone viewport height.                                                                            |
| `PROFILES.mobile.deviceScaleFactor`  | `1.75`                                                                                                                    | Phone device pixel ratio.                                                                         |
| `PROFILES.mobile.mobile`             | `true`                                                                                                                    | Phone emulation on: mobile user agent, touch, mobile viewport.                                    |
| `RANK_PROFILE`                       | `desktop`                                                                                                                 | The profile whose median sets the public rank.                                                    |
| `NETWORK.downloadBitsPerSecond`      | `10000000`                                                                                                                | Download throughput, bits per second (Chrome DevTools network emulation).                         |
| `NETWORK.uploadBitsPerSecond`        | `5000000`                                                                                                                 | Upload throughput.                                                                                |
| `NETWORK.latencyMs`                  | `40`                                                                                                                      | Added round-trip latency.                                                                         |
| `NETWORK.cpuThrottling`              | `1`                                                                                                                       | CPU slowdown factor; 1 means none.                                                                |
| `END_OF_LOAD.quietMs`                | `2000`                                                                                                                    | "Network quiet" means no request other than video or audio in flight for this long.               |
| `END_OF_LOAD.settleCapMs`            | `20000`                                                                                                                   | The first wait (load, then quiet) stops at this time from navigation start.                       |
| `END_OF_LOAD.scrollIntervalMs`       | `300`                                                                                                                     | Time between two one-screen scrolls.                                                              |
| `END_OF_LOAD.scrollMaxViewports`     | `20`                                                                                                                      | Maximum number of screens scrolled. Scrolling also stops at the bottom of the page.               |
| `END_OF_LOAD.afterScrollCapMs`       | `10000`                                                                                                                   | The second wait (quiet after scrolling) lasts at most this long.                                  |
| `END_OF_LOAD.hardCapMs`              | `30000`                                                                                                                   | Nothing that starts after this time from navigation start is counted.                             |
| `END_OF_LOAD.pollMs`                 | `100`                                                                                                                     | How often the quiet check looks at in-flight requests.                                            |
| `PASSES.base`                        | `3`                                                                                                                       | Passes per page and profile.                                                                      |
| `PASSES.extra`                       | `2`                                                                                                                       | Extra passes when the first three disagree.                                                       |
| `PASSES.spreadThreshold`             | `0.15`                                                                                                                    | Disagreement limit: (largest − smallest) / median.                                                |
| `PASSES.splitMinSide`                | `2`                                                                                                                       | A page whose passes split into two groups of at least this many is left out of the site median.   |
| `MIN_PAGE_BYTES`                     | `8000`                                                                                                                    | A pass under this size is treated as a block page or a splash, not the page.                      |
| `SAMPLE.maxSitemaps`                 | `25`                                                                                                                      | Most sitemap files read for one site, including the index and its children.                       |
| `SAMPLE.maxCandidates`               | `4000`                                                                                                                    | Most page URLs kept from those files, in file order, before the seeded sample.                    |
| `SAMPLE.maxDepth`                    | `3`                                                                                                                       | How many steps a sitemap index is followed from the file named in robots.txt.                     |
| `DEFAULT_UA`                         | `plumebot`                                                                                                                | Default user agent: Chrome with the PlumeBot token appended, robots.txt respected.                |
| `PLUMEBOT_INFO_URL`                  | `https://github.com/rare-labs/plume/blob/main/METHODS.md#plumebot`                                                        | Public page that explains PlumeBot and how to reach us.                                           |
| `PLUMEBOT_TOKEN`                     | `PlumeBot/1.0 (+https://github.com/rare-labs/plume/blob/main/METHODS.md#plumebot)`                                        | Appended to the Chrome user agent.                                                                |
| `CHROME_FLAGS`                       | `--no-sandbox --disable-dev-shm-usage --disable-features=site-per-process,IsolateOrigins --disable-site-isolation-trials` | Keeps cross-site iframes in the page's process so their downloads are visible to the measurement. |

## Exactly what is counted

For each network request, Plume reads the Chrome DevTools Protocol events and counts:

- **Finished requests:** the size Chrome reports when the request finishes (`loadingFinished.encodedDataLength`). That is the compressed size on the wire, headers included.
- **Requests still downloading, failed or cancelled:** the bytes that had arrived (response headers plus every `dataReceived` chunk). Video players that stop a download half-way are counted for what they actually downloaded.
- **Redirects:** each redirect response adds its own size.
- **Stop time:** after the stop, new requests and new chunks are ignored.

Each pass records the total, bytes by resource type, video and audio bytes ("media"), bytes from other organizations' domains ("third party", by registrable domain), request count, why the wait stopped, how long it took, Chrome version, profile, user agent, time and region (`PLUME_REGION`, default `unknown`).

**Why the wait stopped** (`cutoff`):

- `quiet`: the page went quiet after load and again after scrolling.
- `cap20`: the page was still downloading 20 seconds after the start (the first wait hit its cap). This takes priority, because it means the page never went quiet after load.
- `cap30`: the page went quiet after load but not after scrolling, so the second wait hit its cap (10 more seconds or 30 seconds from the start, whichever came first). The raw output records which one under `phases.afterScroll` (`cap10` or `cap30`).

**Pages that serve two versions** (`split`): a single heavy or light pass is an outlier, and the median of five passes already ignores it. But some pages answer with two different versions at random. After all five passes, if the sorted totals have a gap wider than `PASSES.spreadThreshold` with at least `PASSES.splitMinSide` passes on each side, the page's median is just whichever version came up three times. Such a page is marked `split` in the raw output and left out of the site median for that profile; the public results count it under `excludedPages`. Its passes stay in the raw run. If every page of a profile is split, that profile has no measured value.

Example: hopper.com/deals/flights (December 2026) shows "Rare deals from Washington D.C." with about 200 deal images (12.4 MB on desktop) or, when its deals service returns nothing, "No Flight Deals Available" with no images (4.2 MB). The same URL, headers and cookies give either version at random, so it is split on both profiles.

## Measured, modelled, assumed

Every number in `data/public/results.json` (schema 2.1.0) is an object `{ value, status, source }`. A bare number is invalid: `npm run schema` rejects it, and so does the CI `schema` job.

- **measured**: read directly by PLv1 or another instrument. Page bytes (desktop and mobile medians, media bytes, spread, passes, page counts), the CrUX popularity rank, hosting when the IP resolves to a known Québec host or a known CDN, and the site and measured counts.
- **modelled**: computed from measured values by a model. Energy (CO2.js Sustainable Web Design v4), carbon (that energy × Québec grid 41 g/kWh), dollar costs, grades, monthly visits (from the CrUX rank), and the house and solar-panel comparisons.
- **assumed**: a default or a guess. The visit-model anchor, map coordinates, and hosting we could not identify.

Hosting we cannot identify stays `unknown` with status `assumed`; it is never shown as a CDN in the data. An organization we could not measure has `bytesMedian.value` null and a `reason` (for example a bot wall, or every page below the minimum size).

The public site shows the status next to the number.

## Avoidable share

A second pass asks Lighthouse which bytes of each page it already marks as waste. Lighthouse 13 renamed those checks and dropped the ids below, so this pass stays on Lighthouse 12.8.2, where the ids still exist. The site's own Lighthouse CI job is a separate tool and stays on the version pinned for that job.

The pass uses the rank profile (`desktop`: the viewport in `PROFILES.desktop`), Chrome DevTools network emulation set so throughput and latency match `NETWORK` (the conversion is tested: Lighthouse stores kilobits per second, then multiplies by 1024 / 8), no CPU slowdown, the PlumeBot user agent, and a hard stop at `END_OF_LOAD.hardCapMs` (30 seconds) through Lighthouse's `maxWaitForLoad`. When DevTools throttling is on, Lighthouse raises its quiet window to 5.25 seconds. That is longer than `END_OF_LOAD.quietMs` (2 seconds), and this pass does not scroll the way PLv1 does. Those two differences are why a Lighthouse total and a PLv1 total can disagree.

For each page URL, avoidable bytes are the sum of `wastedBytes` on the top-level items of these audits. Nested sub-items are not added again:

- `unused-javascript`
- `unused-css-rules`
- `modern-image-formats`
- `uses-optimized-images`
- `uses-responsive-images`
- `offscreen-images`
- `efficient-animated-content`
- `uses-text-compression`
- `duplicated-javascript`
- `legacy-javascript`

The Lighthouse total for that URL is the `total-byte-weight` audit. A page under `MIN_PAGE_BYTES`, a failed run, or a bot-wall challenge is left out. The same response can appear in more than one audit, so the sum can count some bytes more than once. When the sum is larger than that page's total byte weight, the published figure is the total: a page cannot avoid more bytes than it transferred.

The organization's avoidable bytes are the median of the page sums. Its Lighthouse total is the median of the page totals. The share is that avoidable median divided by the published PLv1 desktop median (`bytesMedian`). If the absolute gap between the two medians is more than 20 % of the PLv1 median, `reliable` is false and the share is null: the public page says the share is not yet reliable instead of printing a percentage. A page that keeps loading past what the two tools treat as "done", such as Radio-Canada, is where this is expected.

The estimated yearly impact is the avoidable median multiplied by the same CrUX visit scenario and the same CO2.js 0.19.0 Sustainable Web Design v4 model as the rest of the result (Québec grid, 41 g/kWh). It is labelled an estimate and shown to 2 significant figures. The full-precision value stays in `results.json`.

The basket is chosen the same way as PLv1, described under PlumeBot below. Each kept URL and its two byte counts are published under `avoidable.pages`, so the median can be checked from the public file.

## PlumeBot

Plume's crawler identifies itself. Its user agent is a normal Chrome user agent followed by `PlumeBot/1.0 (+https://github.com/rare-labs/plume/blob/main/METHODS.md#plumebot)`, which links to this section.

- **robots.txt is respected.** Before measuring a site, PlumeBot reads its `/robots.txt` with that user agent. Rules for `PlumeBot` apply if present, otherwise the rules for `*`. A page that is disallowed is not loaded: the crawler logs it, skips it, and records it under `skipped` in the raw run. If the homepage is disallowed, the whole site is skipped. Following RFC 9309, a missing robots.txt (4xx) allows everything, and an unreachable one (5xx or network error) disallows everything for that run.
- **What it loads.** The homepage and up to four interior pages, 3 to 5 times each on desktop and on mobile, as described above. No forms are submitted, nothing is clicked, no cookie banner is accepted.
- **Which interior pages.** PlumeBot reads every `Sitemap:` line in robots.txt. If there is none, it tries `/sitemap.xml` once. A sitemap index is followed for `SAMPLE.maxDepth` steps, including `.gz` files, up to `SAMPLE.maxSitemaps` files and `SAMPLE.maxCandidates` page URLs. URLs on another host, files such as images and PDFs, a path segment that starts with a dot or looks like a hostname, and URLs robots.txt disallows are left out. The host is lowercased, the fragment and a trailing slash are dropped, and query parameters are sorted, so the same page is not kept twice. Each remaining URL is checked with one HEAD as PlumeBot, or a GET when HEAD does not answer, and a check that takes longer than 15 seconds counts as a reject. Only a final HTTP 200 `text/html` response that is still on the same site is kept, and a reject is replaced by the next URL in that seeded order, up to 40 checks. The rest are grouped by the first segment of the path (`/news/a` and `/news/b` are one section). The seed is the site slug, a colon, and the UTC month (`radio-canada:2026-12`). Each URL is ordered by the SHA-256 of that seed, a newline, and the URL. The sample takes one URL from each section in turn until it has four, so one section cannot fill the basket. The same seed always gives the same URLs, which is why a month of nightly runs measures one basket. If that sample has fewer than four pages, the rest come from homepage navigation links, in the order they appear, with the same robots.txt and same-site rules, and without repeating a URL already chosen. A site with no usable sitemap uses navigation for the whole basket. The raw crawl stores the seed and the source (`sitemap`, `navigation`, or `mixed`) on `sample`, and each chosen page keeps that seed, its URL, its own source (`sitemap` or `nav`), and its role (`section:<name>` or `nav`). Those role and URL values are what the history table stores.
- **Bot protection.** Some sites sit behind bot-protection services (Imperva, Cloudflare, DataDome, PerimeterX, Akamai) that answer a declared bot with a challenge page instead of the site. A pass is treated as blocked, not measured, when the page carries one of these services' markers and has no navigation and almost no text (at most 2 links and 400 characters). A real page served through the same service has links and text and is measured normally. A blocked homepage means the site is not measured (`blockedBy` in the raw run); Plume does not fall back to a disguised user agent.
- **Contact.** To ask a question, report a problem or ask to be excluded, open an issue at https://github.com/rare-labs/plume/issues. To block PlumeBot, add `User-agent: PlumeBot` and `Disallow: /` to your robots.txt.

## Nightly crawl

The published file changes through a pull request, not a push to `main`. Each night at 08:00 UTC the workflow runs the PLv1 crawl, rebuilds `results.json`, and appends the crawl to `plume_private.runs` and `plume_private.page_measurements`. Those tables reject updates and deletes, so a night is a new row. The job stops before the crawl when `SUPABASE_URL` or `SUPABASE_SERVICE_ROLE_KEY` is missing. A local run that should keep the result and skip history passes `--no-history`; the scheduled job and a job started by hand refuse that flag.

The new file is committed on `data/nightly-YYYY-MM-DD`, using the measured date, and opened as a pull request into `main`. One such pull request stays open: the same night's branch is updated, and an older `data/nightly-*` pull request is closed as superseded. The body lists every organization: Wh/visit before and after, grade before and after, the basket seed, and the page URLs added or removed. A row is marked when Wh/visit moves by more than 25% or the grade changes. A new or removed organization is marked too. A basket that changes while the grade and the energy stay put is listed and is not marked. The first line of the body is an HTML comment, `plume-data-diff`, with the date, the label, and the marked slugs. The pull request is labelled `data-flagged` or `data-clean`.

A night that does not run Lighthouse keeps the avoidable pages already published and recomputes the share against that night's PLv1 median. The share is withheld when the two totals disagree by more than 20 %.

The basket seed is the site slug, a colon, and the UTC month, as under PlumeBot. The page URLs are stored on each site as `basket` in `results.json` from the night this starts. Until a previous file has that field, the table says the previous pages were not saved and fills the previous seed from the previous measured date. `basket` is not shown on the site.

A pull request opened with the default workflow token does not start the checks. The repository secret `DATA_PR_TOKEN` (a fine-grained personal access token or a GitHub App token with Contents and Pull requests write on this repository) is what opens the pull request when it is set, so the checks run. Issues write is needed only when `data-flagged` and `data-clean` do not already exist. When the secret is absent, the nightly job runs the schema check and the unit tests before opening the pull request, and the body says the remaining checks have to be started by hand. This repository does not create that secret.

## Example: Bombardier

BOMBARDIER_EXAMPLE

## Known limits

- **Cookie banners are left alone.** Plume never clicks "accept", so it measures what a visitor downloads before choosing. Sites that load trackers or video only after consent look lighter than they are for visitors who accept. A heuristic notes whether a consent banner was visible (`consentBannerSeen`), or `null` when it could not tell.
- **Video is counted only inside the 30-second window.** A looping background video is counted for what downloads in 30 seconds at 10 Mbit/s, not for a whole visit. Longer visits download more.
- **Chrome does not throttle every video.** Chrome's network emulation shapes `fetch`, scripts, images and the local test fixture's video correctly (measured at 1.21 to 1.24 MB/s against a 1.25 MB/s cap). On Bombardier, the `<video>` downloads arrived faster than the cap, at the measuring machine's speed, both with the classic and the per-rule throttling command and with or without the site-isolation flags. Until this is fixed, media bytes depend on the measuring machine's bandwidth, and non-media bytes are the robust part of the number. Media bytes are stored separately so the two can be compared.
- **Declared bots can get a different page.** PlumeBot says who it is, so a site that serves declared bots a lighter or blocked page is measured as it treats PlumeBot. `--ua=chrome` drops the token and skips the robots.txt check, for comparison runs only; the published ranking uses `plumebot`.
- **One place, one machine.** Download speed and content vary by region; each pass records `region` and Chrome version. Some sites personalize by location: measured from `aws-us-east-1`, Hopper shows deals from Washington D.C., not Montréal.
- **The basket is small.** Up to five pages per site. The sitemap sample is stable for a calendar month and can change the next month, so a December median and a January median are not the same set of pages. The first path segment is the section, so a site whose URLs all start with a language code is one section and the hash chooses inside it. Only the first `SAMPLE.maxCandidates` URLs in the sitemap are eligible. The URLs and the seed are saved with the raw run so a later run can reuse them (`--reuse-basket`).
