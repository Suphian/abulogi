import { expect, test } from "@playwright/test";
import { openDriverLocation, assign, button, deliver, field, fillOrder, goToStep, offlineTiles, start, stop, switchPerson, wholeDay } from "./helpers";

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date("2026-12-27T08:00:00Z") });
});

test("merchant pickup alerts show a private device notification only when enabled", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "Notification", { value: { permission: "granted" } });
    ServiceWorkerRegistration.prototype.showNotification = async (_title, options) => {
      sessionStorage.setItem("test-notice", options?.body ?? "");
    };
  });
  await start(page, "Sameer");
  await wholeDay(page);
  await page.goto("/shop/settings");
  const alerts = page.getByRole("switch", { name: "Push notifications" });
  await alerts.click();
  await expect(alerts).toBeChecked();
  await fillOrder(page);
  await button(page, "Create parcel").click();
  await page.waitForURL(/\/shop\/shipments\/ABU-\d+$/);
  await page.goto("/shop");
  const body = () => page.evaluate(() => sessionStorage.getItem("test-notice"));
  expect(await body()).toBeNull();
  await page.clock.fastForward("05:00");
  await expect.poll(body).toBe("You have a new pickup update.");
});

test("a shop raises the fee, sees a driver cancel and follows the next driver through delivery", async ({ page, context, isMobile }) => {
  test.setTimeout(120_000);
  await offlineTiles(page);
  await start(page, "Sameer");
  await wholeDay(page);
  const office = await context.newPage();
  await offlineTiles(office);
  await start(office, "Hala");
  const driver = await context.newPage();
  await offlineTiles(driver);
  await start(driver, "Dana");
  // Start from the default Hebron origin. The sample position in Bethlehem
  // puts this immediate delivery beyond the three-hour window.
  await openDriverLocation(driver);
  const location = driver.getByRole("dialog", { name: "Location" });
  await button(location, "Stop sharing").click();
  await button(location, "Close").click();
  await fillOrder(page);
  await field(page, "Delivery fee").fill("40");
  await button(page, "Create parcel").click();
  await page.waitForURL(/\/shop\/shipments\/ABU-\d+$/);
  const id = new URL(page.url()).pathname.split("/").pop()!;
  const path = "/shop/shipments/" + id;
  const main = page.getByRole("main");
  const qr = main.getByRole("link", { name: "Show QR code" });
  await expect(main.getByText("Finding a driver", { exact: true }).first()).toBeVisible();
  await expect(main.getByText("2 drivers can see it")).toBeVisible();
  await expect(qr).toHaveAttribute("href", path + "/label");
  await expect(main.getByRole("group", { name: "Shipment map" })).toBeVisible();
  await qr.click();
  await expect(main.getByText("Finding a driver", { exact: true }).first()).toBeVisible();
  await expect(main.getByRole("img", { name: "Parcel QR code" })).toBeVisible();
  const notice = page.locator('.ui-toast a[href="' + path + '"]');
  await page.goto("/shop");
  await expect(main.getByRole("link", { name: /Awaiting pickup/ })).toBeVisible();
  await page.clock.fastForward("05:00");
  await expect(notice).toHaveCount(1);
  await expect(notice).toContainText(isMobile ? /No driver yet. Try ₪[0-9]+/ : /Try raising the delivery fee to ₪[0-9]+/);
  const suggestion = Number((await notice.innerText()).match(/₪(\d+)/)![1]);
  expect(suggestion).toBeGreaterThan(40);
  const total = "₪" + (150 + suggestion);
  await expect(main.locator('.ui-summary-item[href="' + path + '"]')).toContainText("Nobody has accepted yet");
  await notice.click();
  await expect(page).toHaveURL(path);
  await expect(main.getByText("Nobody has accepted yet", { exact: true })).toBeVisible();
  await expect(qr).toHaveAttribute("href", path + "/label");
  await expect(main.getByText(total, { exact: true })).toBeVisible();
  const raise = button(main, /Raise to/);
  await expect(raise).toHaveCount(1);
  await expect(raise).toContainText("₪" + suggestion);
  await page.reload();
  await expect(raise).toBeVisible();
  await expect(notice).toHaveCount(0);
  await raise.click();
  await expect(main.getByText("Finding a driver", { exact: true }).first()).toBeVisible();
  await expect(main.getByText(total, { exact: true }).first()).toBeVisible();
  await expect(raise).toHaveCount(0);
  await expect(notice).toHaveCount(0);

  await page.goto("/shop/payouts");
  await expect(main.getByRole("heading", { level: 1 })).toBeVisible();

  await office.goto("/dispatch/parcels/" + id);
  await assign(office, "Dana");
  await expect(notice).toHaveText(/Pickup confirmed/);
  await notice.click();
  await expect(page).toHaveURL(path);
  await expect(main.getByText("Pickup confirmed", { exact: true }).first()).toBeVisible();
  await expect(main.getByText(/Dana.*Skoda Fabia/)).toBeVisible();
  await expect(main.getByText("Pickup as soon as possible", { exact: true })).toBeVisible();
  await expect(main.getByText("On the way", { exact: true })).toHaveCount(0);
  await expect(qr).toHaveAttribute("href", path + "/label");
  await page.reload();
  await expect(main.getByText("Pickup confirmed", { exact: true }).first()).toBeVisible();
  await expect(notice).toHaveCount(0);

  await page.goto("/shop/shipments");
  const row = main.locator(".ui-line").filter({ hasText: id });
  await expect(row).toContainText("Skoda Fabia");
  if (isMobile) await button(main, "Select").click();
  await expect(row.getByRole("checkbox")).toBeVisible();
  await stop(driver, id);
  await driver.getByText("More actions", { exact: true }).click();
  await button(driver, "Cancel pickup").click();
  await button(driver.getByRole("dialog", { name: "Cancel pickup?" }), "Cancel pickup").click();
  await expect(notice).toContainText("another driver");
  await expect(row).toContainText("1 driver can see it");
  await switchPerson(driver, "Karam");
  await expect(row).toContainText("1 driver can see it");
  await notice.click();
  await expect(page).toHaveURL(path);
  await expect(main.getByText("Finding a driver", { exact: true }).first()).toBeVisible();
  await expect(main.getByText("Pickup cancelled. We’re looking for another driver.")).toBeVisible();
  await expect(qr).toHaveAttribute("href", path + "/label");
  await expect(main.getByRole("list", { name: "Where the parcel is" })).toContainText("Pickup cancelled");

  await office.goto("/dispatch/parcels/" + id);
  await assign(office, "Karam");
  await expect(notice).toHaveCount(1);
  await expect(notice).toHaveText(/Pickup confirmed/);
  await expect(main.getByText(/Karam.*Ford Transit/)).toBeVisible();
  await expect(main.getByText(/We’re looking for another driver/)).toHaveCount(0);
  await stop(driver, id);
  await expect(driver.getByRole("main")).not.toContainText(/AbuLogi 2\.5%|You get/);
  await button(driver, "Picked up").click();
  await expect(main.getByText("Picked up", { exact: true }).first()).toBeVisible();
  await expect(notice).toHaveCount(0);
  await expect(main.getByText(/Karam.*Ford Transit/)).toBeVisible();
  await expect(main.getByText("Pickup as soon as possible")).toHaveCount(0);
  await button(driver, "Start delivery").click();
  await expect(main.getByText("On the way", { exact: true }).first()).toBeVisible();
  await deliver(driver, 150 + suggestion, "STATUS-1");
  await expect(main.getByText("Delivered · payout pending", { exact: true })).toBeVisible();
  await expect(raise).toHaveCount(0);
  await expect(notice).toHaveCount(0);
});

test("a shop with no matching driver keeps the pickup code without a fee prompt", async ({ page }) => {
  await offlineTiles(page);
  await start(page, "Sameer");
  await fillOrder(page);
  await goToStep(page, "Parcel");
  await button(page, "Vehicle Any").click();
  const choices = page.getByRole("dialog", { name: "Vehicle" });
  await choices.getByRole("checkbox", { name: "Taxi", exact: true }).check();
  await button(choices, "Done").click();
  await page.getByRole("switch", { name: "Fragile" }).check();
  await goToStep(page, "Payment");
  await button(page, "Create parcel").click();
  await page.waitForURL(/\/shop\/shipments\/ABU-\d+$/);
  const main = page.getByRole("main");
  await expect(main.getByText("Fragile", { exact: true })).toBeVisible();
  await expect(main.getByText("No drivers available")).toBeVisible();
  await page.clock.fastForward("06:00");
  await expect(main.getByText("Nobody has accepted yet", { exact: true })).toBeVisible();
  await expect(main.getByText("No drivers available")).toBeVisible();
  await expect(button(main, /Raise|Another amount/)).toHaveCount(0);
  await expect(main.getByRole("link", { name: "Show QR code" })).toBeVisible();
  const path = new URL(page.url()).pathname;
  await page.goto("/shop/shipments");
  const row = main.locator(".ui-line").filter({ has: page.locator('a[href="' + path + '"]') });
  await expect(row.getByText("Fragile", { exact: true })).toBeVisible();
});

test("Arabic fee review keeps the shipment and QR action usable on a narrow phone", async ({ page, hasTouch }) => {
  if (hasTouch) await page.setViewportSize({ width: 360, height: 740 });
  await offlineTiles(page);
  await start(page, "Sameer", "ar");
  await wholeDay(page);
  const main = page.getByRole("main");
  const waiting = main.locator(".ui-summary-item").filter({ hasText: "لم يقبل أي سائق بعد" }).first();
  await waiting.click();
  await expect(main.getByRole("link", { name: "عرض رمز الاستلام" })).toBeVisible();
  const raise = button(main, /ارفع الأجرة إلى/);
  await expect(raise).toContainText(/[0-9]/);
  expect(await main.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
  await raise.click();
  await expect(main.getByText("جارٍ البحث عن سائق", { exact: true }).first()).toBeVisible();
  await expect(raise).toHaveCount(0);
});

test("a shop can raise the fee once from the simulated inbox", async ({ page }) => {
  await offlineTiles(page);
  await start(page, "Sameer");
  await wholeDay(page);
  await page.goto("/messages");
  const main = page.getByRole("main");
  await main.locator(".ui-line").filter({ hasText: "Khutwa Shoes" }).getByRole("button").click();
  const action = button(page, /Raise to/);
  await expect(action).toHaveCount(1);
  await action.click();
  await expect(action).toHaveCount(0);
  await page.reload();
  await expect(page.getByText("When will the order arrive?", { exact: true }).last()).toBeVisible();
  await expect(action).toHaveCount(0);
  await expect(page.getByText(/Try raising the delivery fee/)).toHaveCount(0);
});
