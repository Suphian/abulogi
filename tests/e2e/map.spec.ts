import { expect, test, type Page } from "@playwright/test";
import { button, deliver, offlineTiles, start, stop, type Language } from "./helpers";

const mapName = /^(Day map|خريطة اليوم)$/;

function dayMap(page: Page) {
  return page.getByRole("group", { name: mapName });
}

function wide(page: Page) {
  return (page.viewportSize()?.width ?? 0) >= 1024;
}

// The switch sits in the title bar on a laptop. On a phone it is the Map tab.
async function openMap(page: Page, lang: Language = "en") {
  if (wide(page)) {
    const views = page.getByRole("group", { name: lang === "en" ? "View" : "طريقة العرض" });
    await button(views, lang === "en" ? "Map" : "خريطة").click();
  } else {
    await page.getByRole("link", { name: lang === "en" ? "Map" : "الخريطة", exact: true }).click();
  }
  await expect(page).toHaveURL(/view=map/);
  await expect(dayMap(page)).toBeVisible({ timeout: 20_000 });
}

function panel(page: Page, name: string | RegExp) {
  return wide(page) ? page.getByRole("complementary", { name }) : page.getByRole("dialog", { name });
}

// A laptop wide enough for both starts with the drivers beside the map.
async function closeDrivers(page: Page) {
  if (!wide(page)) return;
  const drivers = page.getByRole("complementary", { name: "Drivers" });
  await button(drivers, "Close").click();
  await expect(drivers).toHaveCount(0);
}

// On a phone the panel is a page over the map. Go back to reach the map again.
async function backToMap(page: Page, open: ReturnType<typeof panel>) {
  if (wide(page)) return;
  await button(open, "Close").click();
  await expect(open).toHaveCount(0);
}

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-27T08:00:00Z"));
  // The tiles are stubbed, so every test also covers a map that cannot load.
  await offlineTiles(page);
});

test("Today opens as a map with every driver and what waits where", async ({ page }) => {
  await start(page, "Hala");
  await openMap(page);
  const map = dayMap(page);
  await expect(map.getByRole("status")).toHaveText("Map unavailable");
  await expect(button(map, /^Karam · now$/)).toBeVisible();
  await expect(button(map, /^Dana · now$/)).toBeVisible();
  await expect(button(map, /^Dar Home Goods · \d+ parcels · .*No driver 2$/)).toBeVisible();
  await expect(button(map, /^Taffuh · 1 parcel · Late 1$/)).toBeVisible();
  await expect(map.getByText("Driver positions are simulated")).toBeVisible();
  await expect(map.getByRole("link", { name: "© OpenStreetMap contributors" })).toBeVisible();
  // A town is one marker for the whole town. No buyer has a pin of their own.
  await expect(map.getByRole("button", { name: /ABU-\d+/ })).toHaveCount(0);
});

test("a driver, a town and a shop on the map open the same panels as the list", async ({ page }) => {
  await start(page, "Hala");
  await openMap(page);
  await closeDrivers(page);
  const map = dayMap(page);

  // The keyboard reaches a marker like any other button.
  await button(map, /^Karam · now$/).press("Enter");
  await expect(page).toHaveURL(/driver=u-driver-1/);
  const karam = panel(page, "Karam");
  await expect(karam.getByRole("progressbar", { name: "Run" })).toBeVisible();
  await expect(karam).toContainText(/\d+ of \d+ stops/);
  await expect(karam.getByRole("definition").filter({ hasText: /^Simulated · now$/ })).toBeVisible();
  await button(karam, "Close").click();

  await button(map, /^Taffuh · 1 parcel/).click();
  await expect(page).toHaveURL(/parcel=ABU-1020/);
  const parcel = panel(page, "ABU-1020");
  await expect(parcel.getByRole("definition").filter({ hasText: /^Driver Karam$/ })).toBeVisible();
  await expect(parcel.getByText("Late", { exact: true })).toBeVisible();
  await expect(parcel.getByText("Today, 09:00–12:00", { exact: true })).toBeVisible();
  await expect(parcel.getByText("Question from")).toBeVisible();
  await expect(parcel.getByRole("definition").filter({ hasText: /^Khutwa Shoes$/ })).toBeVisible();
  await expect(parcel.getByText("When will the order arrive?")).toBeVisible();
  await expect(button(parcel, "Answer")).toBeVisible();
  await expect(parcel.getByText("Sample photo")).toBeVisible();
  await expect(button(parcel, /^Contact /)).toHaveCount(3);
  await expect(parcel.getByRole("link", { name: "Open parcel" })).toHaveAttribute("href", "/dispatch/parcels/ABU-1020");
  if (wide(page)) await expect(button(map, /^Taffuh · 1 parcel/)).toHaveAttribute("aria-pressed", "true");
  await button(parcel, "Close").click();

  await button(map, /^Khutwa Shoes · \d+ parcels · Store/).click();
  await expect(page).toHaveURL(/place=shop/);
  const store = panel(page, "Khutwa Shoes · Store");
  await expect(button(store, /ABU-1025/)).toBeVisible();
  await expect(button(store, /ABU-1031/)).toHaveCount(0);
  await button(store, "Close").click();

  await button(map, /^Khutwa Shoes · 1 parcel · Warehouse/).click();
  await expect(page).toHaveURL(/parcel=ABU-1031/);
  const pickup = panel(page, "ABU-1031");
  await expect(pickup.getByText("Finding a driver", { exact: true }).first()).toBeVisible();
  await expect(page).toHaveURL(/view=map/);
});

test("the Today filters decide what the map shows", async ({ page, isMobile }) => {
  await start(page, "Hala");
  await openMap(page);
  await closeDrivers(page);
  const map = dayMap(page);
  const chips = page.getByRole("group", { name: "Parcels" });
  await expect(button(map, /^Taffuh/)).toBeVisible();

  async function filter(value: string, label: RegExp) {
    if (!isMobile) return button(chips, label).click();
    await button(page, "Filter").click();
    await page.getByRole("combobox", { name: "Parcels" }).selectOption(value);
    await button(page, "Apply").click();
  }
  await filter("pickups", /^Pickups \d+$/);
  // Each pickup location of a shop is a marker of its own.
  await expect(button(map, /^Wasla Phone Accessories · \d+ parcels · Store/)).toBeVisible();
  await expect(button(map, /^Wasla Phone Accessories · 1 parcel · Warehouse/)).toBeVisible();
  await expect(button(map, /^Taffuh/)).toHaveCount(0);
  // Drivers stay, so the nearest one is easy to find.
  await expect(button(map, /^Dana · now$/)).toBeVisible();

  await expect(page).toHaveURL(/view=map/);

  await filter("all", /^All \d+$/);
  await expect(button(map, /^Taffuh/)).toBeVisible();
});

test("the map and its place names read in Arabic", async ({ page }) => {
  await start(page, "Hala", "ar");
  await openMap(page, "ar");
  const map = dayMap(page);
  await expect(map).toHaveAttribute("dir", "rtl");
  await expect(map.getByRole("status")).toHaveText("الخريطة غير متاحة");
  await expect(button(map, /^أحذية خطوة · .*المستودع/)).toBeVisible();
  await expect(button(map, /^تفوح · طرد واحد · متأخر 1$/)).toBeVisible();
  await expect(button(map, /^كرم · /)).toBeVisible();
  await expect(map.getByText("مواقع السائقين تجريبية")).toBeVisible();
});

test("a stop a driver fails in another tab changes the open map and panel", async ({ page, context }) => {
  test.slow(); // Three tabs draw maps at once.
  await start(page, "Hala");
  await openMap(page);
  const map = dayMap(page);
  await button(map, /^Taffuh · 1 parcel · Late 1$/).click();
  const details = panel(page, "ABU-1020");
  await expect(details.getByText("Driver Karam", { exact: true })).toBeVisible();
  await page.evaluate(() => { (window as { kept?: boolean }).kept = true; });

  // Each tab keeps its own person. The parcels are shared by the browser.
  const phone = await context.newPage();
  await start(phone, "Karam");
  await stop(phone, "ABU-1020");
  await button(phone, "Could not deliver").click();
  const failure = phone.getByRole("dialog", { name: "Could not deliver" });
  await failure.getByRole("combobox", { name: "Reason" }).selectOption({ label: "No answer" });
  await failure.getByRole("combobox", { name: "Who acts next" }).selectOption({ label: "Dispatch" });
  await button(failure, "Save").click();
  await expect(phone.getByRole("img", { name: "Delivery failed" })).toBeVisible();

  // The panel that was open is still open, and now says what happened.
  await expect(details.getByText("No answer", { exact: true })).toBeVisible();
  await expect(button(details, "Schedule retry")).toBeVisible();
  await expect(page).toHaveURL(/view=map.*parcel=ABU-1020|parcel=ABU-1020.*view=map/);
  await backToMap(page, details);
  await expect(button(map, /^Taffuh · 1 parcel · Problems 1/)).toBeVisible();
  expect(await page.evaluate(() => (window as { kept?: boolean }).kept)).toBe(true);

  // A delivery takes the parcel off the map. The open panel stays and says so.
  await button(map, /^Beit Sahour · 1 parcel/).click();
  const second = panel(page, "ABU-1021");
  await expect(second.getByText("Driver Dana", { exact: true })).toBeVisible();
  const other = await context.newPage();
  await start(other, "Dana");
  await stop(other, "ABU-1021");
  await deliver(other, 105, "LIVE-105");
  await expect(second.getByRole("definition").filter({ hasText: /^Buyer$/ })).toBeVisible();
  await backToMap(page, second);
  await expect(button(map, /^Beit Sahour/)).toHaveCount(0);
  expect(await page.evaluate(() => (window as { kept?: boolean }).kept)).toBe(true);
});

test("Karam delivers ABU-1020 and dispatch sees the buyer payment in the open panel", async ({ page, context }) => {
  await start(page, "Hala");
  await page.goto("/dispatch?parcel=ABU-1020");
  const details = panel(page, "Parcel ABU-1020");
  const payment = details.locator('dt:text-is("Payment") + dd');
  const tracking = details.getByRole("list", { name: "Where the parcel is" });
  const steps = tracking.locator(":scope > li > ol > li");
  await expect(payment).toHaveText("Not paid ₪230");
  await expect(steps.last()).toHaveText("Payment ₪230");
  await expect(details.getByRole("heading", { name: "Tracking" })).toBeVisible();
  if (wide(page)) await expect(tracking).toBeInViewport();

  const phone = await context.newPage();
  await offlineTiles(phone);
  await start(phone, "Karam");
  await stop(phone, "ABU-1020");
  await deliver(phone, 230, "LIVE-230");

  await expect(payment).toHaveText("Paid ₪230");
  await expect(steps.last()).toHaveAttribute("aria-current", "step");
  await expect(steps.last()).toHaveText(/^Paid ₪230\s*\d\d:\d\d$/);
  await expect(steps.nth(-2)).toHaveText(/^Delivered in Taffuh\s*\d\d:\d\d$/);
  await expect(tracking).not.toContainText("LIVE-230");
  await expect(tracking).not.toContainText("Payment ₪230");
});

test("the map's one-second timer stops when the tab is hidden or the map is closed", async ({ page }) => {
  await page.addInitScript(() => {
    const seconds = new Set<number>();
    const set = window.setInterval.bind(window), clear = window.clearInterval.bind(window);
    window.setInterval = ((handler: TimerHandler, delay?: number, ...rest: unknown[]) => {
      const id = set(handler, delay, ...rest);
      if (delay === 1000) seconds.add(id);
      return id;
    }) as typeof window.setInterval;
    window.clearInterval = ((id?: number) => {
      if (id !== undefined) seconds.delete(id);
      clear(id);
    }) as typeof window.clearInterval;
    (window as { ticking?: () => number }).ticking = () => seconds.size;
  });
  const ticking = () => page.evaluate(() => (window as { ticking?: () => number }).ticking!());
  const show = (state: "hidden" | "visible") => page.evaluate(state => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => state });
    document.dispatchEvent(new Event("visibilitychange"));
  }, state);

  await start(page, "Hala");
  await expect.poll(ticking).toBe(0);
  await openMap(page);
  await expect(button(dayMap(page), /^Karam · now$/)).toBeVisible();
  await expect.poll(ticking).toBe(1);

  await show("hidden");
  await expect.poll(ticking).toBe(0);
  await show("visible");
  await expect.poll(ticking).toBe(1);

  if (wide(page)) await button(page.getByRole("group", { name: "View" }), "List").click();
  else await page.getByRole("link", { name: "Today", exact: true }).click();
  await expect(dayMap(page)).toHaveCount(0);
  await expect.poll(ticking).toBe(0);
});
