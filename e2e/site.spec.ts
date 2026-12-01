import results from "../data/public/results.json" with { type: "json" };
import { expect, test } from "./fixtures";

test.describe("home", () => {
  test("renders the ranking of 14 organizations", async ({ page }) => {
    await page.goto("/");
    const rows = page.locator("ol.rows li");
    await expect(rows).toHaveCount(14);
    await expect(page.locator("ol.rows li button.row")).toHaveCount(14);
    for (const site of results.sites) {
      const row = page.locator("ol.rows li button.row", { hasText: site.name });
      await expect(row).toHaveCount(1);
      if (site.bytesMedian.value == null) await expect(row).toContainText("Not measured");
      else await expect(row).not.toContainText("Not measured");
    }
  });
});

test.describe("methods", () => {
  test("does not publish the measurement method", async ({ page }) => {
    await page.goto("/methods");
    const panel = page.locator("#panel");
    await expect(panel.getByRole("heading", { level: 1, name: "Method" })).toBeVisible();
    await expect(panel).toContainText("not published");
    await expect(panel).toContainText("whole life of the plants");
    await expect(panel).not.toContainText("g/kWh");
    await expect(panel).not.toContainText("494");
    await page.locator('header [data-lang="fr"]').click();
    await expect(panel).toContainText("toute la vie des centrales");
    await expect(panel).not.toContainText("g/kWh");
    await page.locator('header [data-lang="en"]').click();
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
