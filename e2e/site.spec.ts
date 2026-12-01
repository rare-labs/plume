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
    await expect(why).toHaveText("Product");
    await expect(page.locator("html")).toHaveAttribute("lang", "en");

    await page.locator('header [data-lang="fr"]').click();
    await expect(why).toHaveText("Produit");
    await expect(page.locator("html")).toHaveAttribute("lang", "fr");
    await expect(page.locator('header [data-lang="fr"]')).toHaveAttribute("aria-pressed", "true");
    expect(await page.evaluate(() => localStorage.getItem("plume-lang"))).toBe("fr");

    await page.locator('header [data-lang="en"]').click();
    await expect(why).toHaveText("Product");
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
  });

  test("keeps the stored language across reloads", async ({ page }) => {
    await page.goto("/");
    await page.locator('header [data-lang="fr"]').click();
    await page.reload();
    await expect(page.locator("header [data-why]")).toHaveText("Produit");
    await expect(page.locator("html")).toHaveAttribute("lang", "fr");
  });

  test.describe("with a French browser", () => {
    test.use({ locale: "fr-CA" });

    test("follows navigator.language when nothing is stored", async ({ page }) => {
      await page.goto("/");
      await expect(page.locator("header [data-why]")).toHaveText("Produit");
      await expect(page.locator("html")).toHaveAttribute("lang", "fr");
    });
  });
});
