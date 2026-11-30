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

A site's number is the middle value of its pages: the homepage plus up to four pages linked from its navigation or listed in its sitemap.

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
| `MIN_PAGE_BYTES`                     | `8000`                                                                                                                    | A pass under this size is treated as a block page or a splash, not the page.                      |
| `DEFAULT_UA`                         | `chrome`                                                                                                                  | Default user agent: plain Chrome.                                                                 |
| `PLUMEBOT_TOKEN`                     | `PlumeBot/1.0 (+https://plume-overload8.vercel.app/bot)`                                                                  | Appended to the Chrome user agent with `--ua=plumebot`.                                           |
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

## Example: Bombardier

BOMBARDIER_EXAMPLE

## Known limits

- **Cookie banners are left alone.** Plume never clicks "accept", so it measures what a visitor downloads before choosing. Sites that load trackers or video only after consent look lighter than they are for visitors who accept. A heuristic notes whether a consent banner was visible (`consentBannerSeen`), or `null` when it could not tell.
- **Video is counted only inside the 30-second window.** A looping background video is counted for what downloads in 30 seconds at 10 Mbit/s, not for a whole visit. Longer visits download more.
- **Chrome does not throttle every video.** Chrome's network emulation shapes `fetch`, scripts, images and the local test fixture's video correctly (measured at 1.21 to 1.24 MB/s against a 1.25 MB/s cap). On Bombardier, the `<video>` downloads arrived faster than the cap, at the measuring machine's speed, both with the classic and the per-rule throttling command and with or without the site-isolation flags. Until this is fixed, media bytes depend on the measuring machine's bandwidth, and non-media bytes are the robust part of the number. Media bytes are stored separately so the two can be compared.
- **User agent and robots.txt.** By default Plume presents itself as ordinary Chrome, because some sites serve a different, lighter page to declared bots. With `--ua=plumebot` it appends `PlumeBot/1.0` and skips pages that robots.txt disallows for it. The published ranking uses `chrome`.
- **One place, one machine.** Download speed and content vary by region; each pass records `region` and Chrome version.
- **The basket is small.** Up to five pages per site, chosen from navigation and the sitemap. The URLs are saved with the raw run so a later run can reuse them (`--reuse-basket`).
