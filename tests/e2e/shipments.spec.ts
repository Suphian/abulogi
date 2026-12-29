import { expect, test } from "@playwright/test";
import { button, offlineTiles, start, unfold } from "./helpers";

test("a shipment opens on its own page and returns to the filtered results", async ({ page, hasTouch }) => {
  if (hasTouch) await page.setViewportSize({ width: 360, height: 740 });
  await offlineTiles(page);
  await start(page, "Sameer");
  const results = "/shop/shipments?filter=moving&q=ABU-1020";
  await page.goto(results);
  const list = page.getByRole("region", { name: "Shipments" });
  const row = list.getByRole("link", { name: /Winter boots/ });
  await row.click();
  await expect(page).toHaveURL(/\/shop\/shipments\/ABU-1020(?:\?|$)/);
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { level: 1 })).toHaveText("ABU-1020");
  await expect(list).toBeHidden();
  await expect(main.getByRole("link", { name: "Open map" })).toHaveAttribute("href", /google\.com\/maps\/search/);
  await expect(main.getByRole("link", { name: "+970 56 900 0120" })).toHaveAttribute("href", "tel:0569000120");
  await expect(main.getByRole("list", { name: "Where the parcel is" })).toContainText("Held at a checkpoint");
  const map = main.getByRole("group", { name: "Shipment map" });
  // It can be a store, a warehouse or a pinned spot, so the pin says which.
  await expect(map.getByRole("img", { name: "Pickup location · Store · Hebron", exact: true })).toBeVisible();
  await expect(map.getByRole("img", { name: /^Buyer/ })).toBeVisible();
  await unfold(page);
  await expect(main.getByText("INV-220", { exact: true })).toBeVisible();
  expect(await main.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);

  await main.getByRole("link", { name: "Back to Shipments" }).click();
  await expect(page).toHaveURL(results);
  await expect(page.getByRole("searchbox", { name: "Search shipments" })).toHaveValue("ABU-1020");
  await expect(button(page, "On the way")).toHaveAttribute("aria-pressed", "true");
  await expect(row).toBeVisible();
});

test("an Arabic returns bookmark opens the shipment and links back to returns", async ({ page }) => {
  await offlineTiles(page);
  await start(page, "Sameer", "ar");
  await page.goto("/shop/returns?parcel=ABU-1017");
  await expect(page).toHaveURL("/shop/shipments/ABU-1017?filter=returns");
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { level: 1 })).toHaveText("ABU-1017");
  const map = main.getByRole("group", { name: "خريطة الشحنة" });
  await expect(map.getByRole("img", { name: "موقع الاستلام · المتجر · الخليل", exact: true })).toBeVisible();
  await expect(map.getByRole("img", { name: /^المستلم/ })).toBeVisible();
  await main.getByRole("link", { name: "المرتجعات" }).click();
  await expect(page).toHaveURL("/shop/returns");
  await expect(main.getByRole("link", { name: /حذاء جلد رجالي/ }))
    .toHaveAttribute("href", "/shop/shipments/ABU-1017?filter=returns");
});

test("selecting a shipment for pickup keeps the list open", async ({ page }) => {
  await start(page, "Omar");
  const results = "/shop/shipments?q=ABU-1032";
  await page.goto(results);
  const list = page.getByRole("region", { name: "Shipments" });
  await list.getByRole("checkbox", { name: "Select ABU-1032" }).check();
  await button(page, "Request pickup").click();
  await expect(page).toHaveURL(results);
  await expect(list.getByRole("link", { name: /Pickup requested/ })).toBeVisible();
  await expect(list.getByRole("checkbox")).toHaveCount(0);
});
