/** Minimal robots.txt reader: groups by user-agent, longest Allow/Disallow match wins, Allow wins ties. */
export function parseRobots(text) {
  const groups = [];
  let current = null;
  let lastWasAgent = false;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, "").trim();
    const match = /^([A-Za-z-]+)\s*:\s*(.*)$/.exec(line);
    if (!match) continue;
    const field = match[1].toLowerCase();
    const value = match[2].trim();
    if (field === "user-agent") {
      if (!lastWasAgent || !current) {
        current = { agents: [], rules: [] };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (!current) continue;
    if (field === "allow" || field === "disallow") current.rules.push({ allow: field === "allow", path: value });
  }
  return groups;
}

/** `Sitemap:` lines apply to the whole file, not to one user-agent group. */
export function sitemapDirectives(text) {
  const urls = [];
  for (const raw of String(text ?? "").split(/\r?\n/)) {
    const line = raw.replace(/#.*/, "").trim();
    const match = /^sitemap\s*:\s*(\S+)/i.exec(line);
    if (match) urls.push(match[1]);
  }
  return urls;
}

function ruleMatches(path, pattern) {
  if (!pattern) return false;
  const anchored = pattern.endsWith("$");
  const body = anchored ? pattern.slice(0, -1) : pattern;
  const regex = new RegExp(
    `^${body
      .split("*")
      .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, "\\$&"))
      .join(".*")}${anchored ? "$" : ""}`,
  );
  return regex.test(path);
}

export function isAllowed(groups, userAgent, url) {
  const token = userAgent.toLowerCase();
  const specific = groups.filter((group) => group.agents.some((agent) => agent !== "*" && token.includes(agent)));
  const applicable = specific.length ? specific : groups.filter((group) => group.agents.includes("*"));
  const target = new URL(url);
  const path = target.pathname + target.search;
  let best = null;
  for (const rule of applicable.flatMap((group) => group.rules)) {
    if (!ruleMatches(path, rule.path)) continue;
    const length = rule.path.length;
    if (!best || length > best.length || (length === best.length && rule.allow)) best = { allow: rule.allow, length };
  }
  return best ? best.allow : true;
}

const DISALLOW_ALL = [{ agents: ["*"], rules: [{ allow: false, path: "/" }] }];

/**
 * RFC 9309: a missing robots.txt (4xx) allows everything; an unreachable one (5xx or network error)
 * means everything is disallowed until it can be read.
 * @returns {Promise<{ groups: object[], status: string }>}
 */
export async function fetchRobots(origin, userAgent) {
  try {
    const response = await fetch(new URL("/robots.txt", origin), {
      redirect: "follow",
      headers: userAgent ? { "User-Agent": userAgent } : {},
    });
    if (response.status >= 500)
      return { groups: DISALLOW_ALL, status: `unreachable (HTTP ${response.status})`, sitemaps: [] };
    if (!response.ok) return { groups: [], status: `none (HTTP ${response.status})`, sitemaps: [] };
    const text = await response.text();
    return { groups: parseRobots(text), status: "read", sitemaps: sitemapDirectives(text) };
  } catch (error) {
    return { groups: DISALLOW_ALL, status: `unreachable (${error.cause?.code || error.message})`, sitemaps: [] };
  }
}
