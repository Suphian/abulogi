import { expect, test } from "@playwright/test";
import { stateKey } from "../../src/data/storage";
import { button, fillOrder, offlineTiles, start } from "./helpers";

for (const lang of ["en", "ar"] as const) {
  test(lang + " · one New parcel action on Overview and every shipment list", async ({ page, isMobile }) => {
    await page.setViewportSize({ width: isMobile ? 360 : 1440, height: 900 });
    await start(page, "Sameer", lang);
    const name = lang === "en" ? "New parcel" : "طرد جديد";
    const action = page.getByRole("link", { name, exact: true });
    const container = page.locator(isMobile ? ".ui-bottom" : ".ui-work-title");
    async function checkAction() {
      await expect(action).toHaveCount(1);
      await expect(container.getByRole("link", { name, exact: true })).toBeVisible();
      await expect(action).toHaveAttribute("href", "/shop/new");
      if (!isMobile) {
        await expect(action).toHaveAttribute("data-variant", "primary");
        const bar = (await container.boundingBox())!;
        const box = (await action.boundingBox())!;
        const gap = lang === "en" ? bar.x + bar.width - box.x - box.width : box.x - bar.x;
        expect(gap).toBeLessThan(32);
      }
    }
    await checkAction();
    await expect(page.locator('.ui-overview button[aria-haspopup="dialog"]')).toHaveCount(isMobile ? 0 : 2);
    if (isMobile) await expect(container.getByRole("link")).toHaveCount(3);
    await page.goto("/shop/shipments");
    await checkAction();
    await page.getByRole("searchbox").fill("no-such-shipment");
    await expect(button(page, lang === "en" ? "Clear filters" : "مسح الفلاتر")).toBeVisible();
    await checkAction();

    await page.evaluate(key => {
      const state = JSON.parse(localStorage.getItem(key)!);
      state.parcels = [];
      localStorage.setItem(key, JSON.stringify(state));
    }, stateKey);
    await page.goto("/shop/shipments");
    await expect(page.getByText(lang === "en" ? "No shipments yet" : "لا توجد شحنات بعد")).toBeVisible();
    await checkAction();
    await action.click();
    await expect(page).toHaveURL("/shop/new");
  });
}

test("a new parcel sent from Shipments opens its page, and the arrow goes back to the list", async ({ page }) => {
  await offlineTiles(page);
  await start(page, "Sameer");
  await page.goto("/shop/shipments");
  await page.getByRole("link", { name: "New parcel", exact: true }).click();
  await expect(page).toHaveURL("/shop/new");
  await fillOrder(page);
  await button(page, "Create parcel").click();
  await expect(page).toHaveURL(/\/shop\/shipments\/ABU-\d+$/);
  const id = new URL(page.url()).pathname.split("/").pop()!;
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { level: 1 })).toHaveText(id);
  await expect(main.getByRole("group", { name: "Shipment map" })).toBeVisible();
  await main.getByRole("link", { name: "Back to Shipments", exact: true }).click();
  await expect(page).toHaveURL("/shop/shipments");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Shipments");
  await expect(page.locator(".ui-line").filter({ hasText: id })).toBeVisible();
});
