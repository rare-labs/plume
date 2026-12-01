import { readFileSync, writeFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

type Finding = { page: string; rule: string; impact: string; target: string; help: string };

const BASELINE_URL = new URL("./a11y-baseline.json", import.meta.url);
const BLOCKING = new Set(["serious", "critical"]);
const PAGES: { path: string; ready: (page: Page) => Promise<void> }[] = [
  { path: "/", ready: (page) => expect(page.locator("ol.rows li")).toHaveCount(14) },
  {
    path: "/sites/bombardier",
    ready: (page) => expect(page.locator("#panel h1")).toHaveText("Bombardier"),
  },
  {
    path: "/methods",
    ready: (page) => expect(page.locator("#panel h1")).toHaveText("Method"),
  },
];

const keyOf = (finding: Pick<Finding, "page" | "rule" | "target">) =>
  `${finding.page} | ${finding.rule} | ${finding.target}`;

function readBaseline(): Finding[] {
  return JSON.parse(readFileSync(BASELINE_URL, "utf8")) as Finding[];
}

async function scan(page: Page, path: string): Promise<Finding[]> {
  const { violations } = await new AxeBuilder({ page }).analyze();
  return violations
    .filter((violation) => BLOCKING.has(violation.impact ?? ""))
    .flatMap((violation) =>
      violation.nodes.map((node) => ({
        page: path,
        rule: violation.id,
        impact: violation.impact ?? "",
        target: node.target.map((part) => (Array.isArray(part) ? part.join(" >> ") : part)).join(" >> "),
        help: violation.help,
      })),
    );
}

const update = !!process.env.UPDATE_A11Y_BASELINE;
if (update) test.describe.configure({ mode: "serial" });
const collected: Finding[] = [];

for (const { path, ready } of PAGES) {
  test(`no new serious or critical axe violations on ${path}`, { tag: "@a11y" }, async ({ page }) => {
    await page.goto(path);
    await ready(page);
    const findings = await scan(page, path);

    if (update) {
      collected.push(...findings);
      return;
    }

    const baseline = readBaseline().filter((entry) => entry.page === path);
    const known = new Set(baseline.map(keyOf));
    const found = new Set(findings.map(keyOf));
    const stale = baseline.filter((entry) => !found.has(keyOf(entry)));
    for (const entry of stale) {
      test.info().annotations.push({ type: "fixed (remove from baseline)", description: keyOf(entry) });
    }
    const fresh = findings.filter((finding) => !known.has(keyOf(finding)));
    expect(fresh, "new serious/critical violations not in e2e/a11y-baseline.json").toEqual([]);
  });
}

test.afterAll(() => {
  if (!update) return;
  const sorted = [...collected].sort((a, b) => keyOf(a).localeCompare(keyOf(b)));
  writeFileSync(BASELINE_URL, `${JSON.stringify(sorted, null, 2)}\n`);
});
