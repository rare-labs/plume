import { test as base, expect } from "@playwright/test";

// Map tiles come from a third-party host; block them so tests never depend on tiles rendering.
export const test = base.extend({
  page: async ({ page }, use) => {
    await page.route(/^https:\/\/tiles\.openfreemap\.org\//, (route) => route.abort());
    await use(page);
  },
});

export { expect };
