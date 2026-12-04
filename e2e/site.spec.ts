import results from "../data/public/results.json" with { type: "json" };
import { expect, test } from "./fixtures";

function byVisitEnergy(sites: typeof results.sites) {
  return [...sites].sort((a, b) => {
    const left = a.wh.value;
    const right = b.wh.value;
    if (left == null && right == null) return 0;
    if (left == null) return 1;
    if (right == null) return -1;
    return right - left;
  });
}

test.describe("home", () => {
  test("ranks by energy per visit and keeps the year in a scenario", async ({ page }) => {
    await page.goto("/");
    const ordered = byVisitEnergy(results.sites);
    const rows = page.locator("ol.rows li button.row");
    await expect(rows).toHaveCount(ordered.length);
    for (let index = 0; index < ordered.length; index += 1) {
      const site = ordered[index];
      const row = rows.nth(index);
      await expect(row).toContainText(site.name);
      if (site.wh.value == null) await expect(row).toContainText("Not measured");
      else await expect(row).not.toContainText("Not measured");
    }
    await expect(rows.last()).toContainText("Not measured");
    await expect(rows.last()).not.toContainText("0");

    const panelText = await page.locator("#panel").innerText();
    const scenario = page.locator("#panel section.scenario");
    await expect(scenario.getByRole("heading", { level: 2, name: "Yearly scenario" })).toBeVisible();
    const scenarioText = await scenario.innerText();
    expect(scenarioText.indexOf("Yearly scenario")).toBeLessThan(scenarioText.indexOf("180"));
    expect(scenarioText.indexOf("Yearly scenario")).toBeLessThan(scenarioText.indexOf("320"));
    await expect(scenario).toContainText("assumed");
    await expect(scenario).toContainText("modelled");
    expect(panelText.indexOf(ordered[0].name)).toBeLessThan(panelText.indexOf("Yearly scenario"));
    await expect(page.locator("#panel")).not.toContainText("$");
    await expect(page.locator("#panel")).not.toContainText("houses heated");
    await expect(page.locator("#panel .kpi", { hasText: "Cost" })).toHaveCount(0);
  });
});

test.describe("methods", () => {
  test("does not publish the measurement method", async ({ page }) => {
    await page.goto("/methods");
    const panel = page.locator("#panel");
    await expect(panel.getByRole("heading", { level: 1, name: "Method" })).toBeVisible();
    await expect(panel).toContainText("not published");
    await expect(panel).not.toContainText("PlumeBot");
    await expect(panel).not.toContainText("robots.txt");
    await expect(panel).not.toContainText("Lighthouse");
    await expect(panel).not.toContainText("Bombardier");
    await expect(panel).not.toContainText("Hopper");
    await expect(panel.locator("a[href*='METHODS.md']")).toHaveCount(0);
    const html = await page.content();
    expect(html).not.toContain("PlumeBot");
    expect(html).not.toContain("METHODS.md");
    expect(html).not.toContain("DevTools");
    expect(html).not.toContain("Lighthouse");
    await expect(panel.locator(".status-legend")).toContainText("measured");
    await expect(panel.locator(".status-legend")).toContainText("modelled");
    await expect(panel.locator(".status-legend")).toContainText("assumed");
  });
});

test.describe("labels", () => {
  test("shows a status on the ranking and an avoidable pair on a measured organization", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("#panel abbr.status").first()).toBeVisible();
    await expect(page.locator(".status-legend")).toContainText("modelled");

    await page.goto("/sites/radio-canada");
    const panel = page.locator("#panel");
    const site = results.sites.find((entry) => entry.slug === "radio-canada");
    if (!site) throw new Error("missing radio-canada");
    await expect(panel.locator("section.pair")).toBeVisible();
    if (site.avoidable.bytes.value == null) {
      await expect(panel.locator("section.pair")).toContainText("—");
    } else if (!site.avoidable.reliable) {
      await expect(panel.locator("section.pair")).toContainText("Not yet reliable");
    } else {
      await expect(panel.locator("section.pair")).toContainText("%");
    }
    await expect(panel.locator("abbr.status").first()).toBeVisible();
    await expect(panel.locator("section.visit")).toContainText("1.3");
    await expect(panel.locator("section.scenario .kpi").first()).toContainText("47");
    await expect(panel.locator(".costs")).toContainText("$47,000");
    await expect(panel.locator(".costs")).toContainText("$3,700");
    await expect(panel.locator(".costs > div")).toHaveCount(2);
    await expect(panel).not.toContainText("houses heated");
    await expect(panel.getByRole("heading", { level: 2, name: "Yearly scenario" })).toBeVisible();
  });
});

test.describe("site page", () => {
  test("/sites/bombardier opens the Bombardier panel", async ({ page }) => {
    await page.goto("/sites/bombardier");
    await expect(
      page.locator("#panel").getByRole("heading", { level: 1, name: "Bombardier", exact: true }),
    ).toBeVisible();
    await expect(page).toHaveTitle("Bombardier · Plume");
  });
});

test.describe("language toggle", () => {
  test("switches between French and English", async ({ page }) => {
    await page.goto("/");
    const why = page.locator("header [data-why]");
    await expect(why).toHaveText("Method");
    await expect(page.locator("html")).toHaveAttribute("lang", "en");

    await page.locator('header [data-lang="fr"]').click();
    await expect(why).toHaveText("Méthode");
    await expect(page.locator("html")).toHaveAttribute("lang", "fr");
    await expect(page.locator("section.scenario h2")).toHaveText("Scénario annuel");
    await expect(page.locator("#panel")).not.toContainText("maisons chauffées");
    await expect(page.locator("#panel")).not.toContainText("$");
    await expect(page.locator('header [data-lang="fr"]')).toHaveAttribute("aria-pressed", "true");
    expect(await page.evaluate(() => localStorage.getItem("plume-lang"))).toBe("fr");

    await page.locator('header [data-lang="en"]').click();
    await expect(why).toHaveText("Method");
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
  });

  test("keeps the stored language across reloads", async ({ page }) => {
    await page.goto("/");
    await page.locator('header [data-lang="fr"]').click();
    await page.reload();
    await expect(page.locator("header [data-why]")).toHaveText("Méthode");
    await expect(page.locator("html")).toHaveAttribute("lang", "fr");
  });

  test.describe("with a French browser", () => {
    test.use({ locale: "fr-CA" });

    test("follows navigator.language when nothing is stored", async ({ page }) => {
      await page.goto("/");
      await expect(page.locator("header [data-why]")).toHaveText("Méthode");
      await expect(page.locator("html")).toHaveAttribute("lang", "fr");
    });
  });
});
