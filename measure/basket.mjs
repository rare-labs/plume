/** Same-site basket: the homepage, then up to `extraPages` links from the navigation and the sitemap. */

export function pickLinks(origin, links, limit) {
  const seen = new Set();
  const picked = [];
  for (const link of links) {
    let url;
    try {
      url = new URL(link);
    } catch {
      continue;
    }
    if (url.origin !== new URL(origin).origin) continue;
    if (url.pathname === "/" || seen.has(url.pathname)) continue;
    if (/\.(pdf|jpg|png|svg|zip|css|js)$/i.test(url.pathname)) continue;
    seen.add(url.pathname);
    picked.push(url.href);
    if (picked.length >= limit) break;
  }
  return picked;
}

export async function sitemapUrls(origin, limit) {
  try {
    const response = await fetch(new URL("/sitemap.xml", origin), { redirect: "follow" });
    if (!response.ok) return [];
    const xml = await response.text();
    const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
    return locs
      .filter((loc) => {
        try {
          return new URL(loc).origin === new URL(origin).origin && !/\.(pdf|jpg|png|zip)$/i.test(loc);
        } catch {
          return false;
        }
      })
      .slice(0, limit);
  } catch {
    return [];
  }
}

/**
 * @param {(url: string) => void} [onSkip] called when robots.txt rejects a candidate
 */
export async function buildBasket(site, homeLinks, allowed, skipped, extraPages, onSkip) {
  const inner = [
    ...pickLinks(site.origin, homeLinks || [], extraPages),
    ...(await sitemapUrls(site.origin, extraPages)),
  ];
  const basket = [{ url: site.url, role: "homepage" }];
  const seen = new Set([new URL(site.url).pathname]);
  for (const candidate of inner) {
    const path = new URL(candidate).pathname;
    if (seen.has(path)) continue;
    seen.add(path);
    if (!allowed(candidate)) {
      skipped.push(candidate);
      onSkip?.(candidate);
      continue;
    }
    basket.push({ url: candidate, role: "interior" });
    if (basket.length > extraPages) break;
  }
  return basket;
}
