import { expect, test } from "@playwright/test";
import { button, field, fillOrder, goToStep, offlineTiles, start, unfold } from "./helpers";

test("a shipment opens on its own page and returns to the filtered results", async ({ page, hasTouch }) => {
  if (hasTouch) await page.setViewportSize({ width: 360, height: 740 });
  await offlineTiles(page);
  await start(page, "Sameer");
  const results = "/shop/shipments?filter=moving&q=ABU-1020";
  await page.goto(results);
  const list = page.getByRole("region", { name: "Shipments" });
  const row = list.getByRole("link", { name: /Jamal/ });
  await row.click();
  await expect(page).toHaveURL(/\/shop\/shipments\/ABU-1020(?:\?|$)/);
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { level: 1 })).toHaveText("ABU-1020");
  await expect(list).toBeHidden();
  if (hasTouch) {
    await main.locator('details:has(a[href="tel:0569000120"]) > summary').click();
    await button(main, "Full timeline").click();
  }
  await expect(main.getByRole("link", { name: "Open map" })).toHaveAttribute("href", /google\.com\/maps\/search/);
  await expect(main.getByRole("link", { name: "+970 56 900 0120" })).toHaveAttribute("href", "tel:0569000120");
  await expect(main.getByRole("list", { name: "Where the parcel is" })).toContainText("Held at a checkpoint");
  await expect(main.locator('a[href*="/b/"]')).toHaveCount(0);
  const map = main.getByRole("group", { name: "Shipment map" });
  // It can be a store, a warehouse or a pinned spot, so the pin says which.
  await expect(map.getByRole("img", { name: "Pickup location · Store · Hebron", exact: true })).toBeVisible();
  await expect(map.getByRole("img", { name: /^Buyer/ })).toBeVisible();
  await unfold(page);
  const summary = main.locator("dl").filter({ hasText: "Customer pays" });
  await expect(summary.locator("dt")).toHaveText([
    "Customer pays", "AbuLogi fee (2.5% of \u2066₪230\u2069)", "Subtotal after AbuLogi fee",
    "Delivery fee to driver", "Merchant payout",
  ]);
  await expect(summary.locator("dd")).toHaveText(["₪230", "-₪5.75", "₪224.25", "-₪20", "₪204.25"]);
  await expect(main.getByText("INV-220", { exact: true })).toBeVisible();
  expect(await main.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);

  await main.getByRole("link", { name: "Back to Shipments" }).click();
  await expect(page).toHaveURL(results);
  await expect(page.getByRole("searchbox", { name: "Search shipments" })).toHaveValue("ABU-1020");
  if (hasTouch) await expect(button(page, /^Filter shipments/)).toHaveText("On the way");
  else await expect(button(page, "On the way")).toHaveAttribute("aria-pressed", "true");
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
  await expect(main.getByRole("link", { name: /هدى/ }))
    .toHaveAttribute("href", "/shop/shipments/ABU-1017?filter=returns");
});

test("a waiting shipment already has a pickup code", async ({ page }) => {
  await start(page, "Omar");
  const results = "/shop/shipments?q=ABU-1032";
  await page.goto(results);
  const list = page.getByRole("region", { name: "Shipments" });
  await expect(list).toContainText("Nobody has accepted yet");
  await page.getByRole("link", { name: "Show QR code" }).click();
  await expect(page).toHaveURL(/\/shop\/shipments\/ABU-1032\/label/);
  await expect(page.getByRole("img", { name: "Parcel QR code" })).toBeVisible();
});

test("the suggested fee follows the selected pickup until the shop sets its own price", async ({ page, isMobile }) => {
  await page.clock.setFixedTime(new Date("2026-12-27T08:00:00Z"));
  await start(page, "Sameer");
  await fillOrder(page);
  const fee = field(page, "Delivery fee");
  const pickup = button(page, /^Pick up from /);
  async function choose(name: "Warehouse" | "Store") {
    await goToStep(page, "Route");
    await pickup.click();
    await page.getByRole("menuitemcheckbox", { name }).click();
    await expect(pickup).toHaveAccessibleName(name === "Warehouse" ? "Pick up from Warehouse · Halhul" : "Pick up from Store · Hebron");
    await goToStep(page, "Payment");
  }
  await expect(fee).toHaveValue("20");
  await choose("Warehouse");
  await expect.poll(async () => Number(await fee.inputValue())).toBeGreaterThan(20);
  await choose("Store");
  await expect(fee).toHaveValue("20");
  await fee.fill("27");
  await choose("Warehouse");
  await expect(fee).toHaveValue("27");
  await button(page, "Create parcel").click();
  await expect(page).toHaveURL(/\/shop\/shipments\/ABU-\d+$/);
  await expect(pickup).toHaveAccessibleName("Pick up from Warehouse · Halhul");
  await expect(page.getByRole("main")).toContainText(isMobile ? /Due at door\s*₪177/ : /Buyer pays at the door\s*₪177/);
});
