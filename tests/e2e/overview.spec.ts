import { expect, test } from "@playwright/test";
import { start } from "./helpers";

for (const lang of ["en", "ar"] as const) {
  test(lang + " merchant overview opens scoped lists and parcel details", async ({ page }) => {
    await start(page, "Sameer", lang);
    const main = page.getByRole("main");
    await expect(main.getByRole("heading", { level: 1 })).toHaveText(lang === "en" ? "Overview" : "نظرة عامة");
    const links = main.locator(".ui-metrics a");
    await expect(links).toHaveCount(5);
    for (const [i, path] of ["shipments?filter=waiting", "shipments?filter=moving",
      "shipments?filter=problem", "returns", "payouts"].entries()) {
      await links.nth(i).click();
      await expect(page).toHaveURL("/shop/" + path);
      await page.goto("/shop");
    }
    const parcel = main.locator(".ui-summary-item").first();
    const href = await parcel.getAttribute("href");
    expect(href).toMatch(/^\/shop\/shipments\/ABU-/);
    await parcel.click();
    await expect(page).toHaveURL(href!);
  });
}
