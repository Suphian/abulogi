import { expect, test, type Page } from "@playwright/test";
import { stateKey } from "../../src/data/storage";
import { openDriverLocation, button, chooseLanguage, createOrder, offlineTiles, start, switchPerson, wholeDay } from "./helpers";

const work = (page: Page) => page.getByRole("region", { name: "New work" });
const alerts = (page: Page) => page.getByRole("switch", { name: "Notifications", exact: true });
const cards = (page: Page) => work(page).getByRole("listitem");
// One parcel's own card. A longer trip can hold the same parcel too.
const card = (page: Page, from: string, to: string) =>
  cards(page).filter({ hasText: from, has: page.getByText(to, { exact: true }) }).filter({ hasNotText: "in total" });
const accept = (page: Page) => cards(page).getByRole("button", { name: /^Accept/ });
const available = (page: Page) => page.getByRole("link", { name: "Paths to Opportunity", exact: true });
const assigned = (page: Page, label = "My stops") => page.getByRole("region", { name: label, exact: true }).getByRole("listitem");
const selections = (page: Page) => page.getByRole("checkbox", { name: /^Select ABU-/ });
async function openAvailable(page: Page) {
  await available(page).click();
  await expect(work(page)).toBeVisible();
  await expect(assigned(page)).toHaveCount(0);
}

async function openMyJobs(page: Page) {
  await page.getByRole("navigation").getByRole("link", { name: "Deliveries", exact: true }).click();
  await expect(cards(page)).toHaveCount(0);
}

const told = (page: Page, text: string) => expect(page.getByText(text, { exact: true })).toBeVisible();

/** Four orders wait: one customer buys from three shops, and one more is for tomorrow at 10. */
async function threeShops(page: Page) {
  await page.evaluate(key => {
    const state = JSON.parse(localStorage.getItem(key)!);
    type Row = { status: string; hold: unknown };
    const waits = (p: Row) => p.status === "submitted" && !p.hold;
    const sample = state.parcels.find(waits);
    const order = (i: number, changes: object) => ({ ...sample, id: "ABU-200" + i, invoiceNumber: "TRIP-" + i,
      submitKey: "trip-" + i, buyerToken: "trip-" + i, feeAgorot: 1000, ...changes });
    state.parcels = [...state.parcels.filter((p: Row) => !waits(p)),
      ...["shop-shoes", "shop-phones", "shop-home"].map((shopId, i) => order(i + 1, { shopId })),
      order(4, { shopId: "shop-home", feeAgorot: 4500, pickupAt: "2026-12-28T08:00:00.000Z",
        window: { day: "2026-12-28", from: "10:00", to: "13:00" } })];
    localStorage.setItem(key, JSON.stringify(state));
  }, stateKey);
  await page.reload();
}

test.beforeEach(async ({ page, context }) => {
  // One fixed morning for every tab.
  await page.clock.setFixedTime(new Date("2026-12-27T08:00:00Z"));
  await offlineTiles(page);
  context.on("page", offlineTiles);
});

test("Overview is the default and the board opens all offers in English and Arabic", async ({ page }) => {
  await start(page, "Dana");
  await wholeDay(page);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Overview");
  await page.getByRole("main").getByRole("link", { name: "Deliveries" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Deliveries");
  await expect(assigned(page).first()).toBeVisible();
  const scan = page.getByRole("searchbox", { name: "Enter parcel ID" });
  const tools = button(page, "Trip options");
  await expect(tools).toBeVisible();
  await expect(scan).toHaveCount(0);
  await expect(cards(page)).toHaveCount(0);
  await tools.click();
  await page.getByRole("menuitem", { name: "Find parcel", exact: true }).click();
  const find = page.getByRole("dialog", { name: "Find parcel" });
  await expect(button(find, "Find parcel")).toBeDisabled();
  await scan.fill("ABU-1039");
  await button(find, "Find parcel").click();
  await expect(page).toHaveURL("/driver/stops/ABU-1039");
  await expect(page.getByRole("main").getByText("ABU-1039", { exact: true })).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("link", { name: "Back to Deliveries" }).click();
  await expect(page).toHaveURL("/driver?view=deliveries");

  await page.goto("/driver?view=available");
  await expect(work(page).getByRole("switch")).toHaveCount(0);
  await expect(assigned(page)).toHaveCount(0);
  await expect(tools).toHaveCount(0);
  await expect(scan).toHaveCount(0);
  await expect(cards(page)).toHaveCount(4);
  await expect(button(work(page), /^Show (all|less)$/)).toHaveCount(0);

  await chooseLanguage(page, "ar");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("دروب الرزق");
  const area = page.getByRole("region", { name: "طلبات جديدة" });
  const jobs = page.getByRole("link", { name: "التوصيلات", exact: true });
  const offers = page.getByRole("link", { name: "دروب الرزق", exact: true });
  await expect(page.getByRole("banner").getByRole("switch", { name: "الإشعارات" })).toBeVisible();
  await expect(button(area, "قبول")).toHaveCount(4);
  const arabicStops = assigned(page, "محطاتي");
  const arabicTools = button(page, "خيارات الرحلة");
  await expect(arabicStops).toHaveCount(0);
  await expect(arabicTools).toHaveCount(0);
  await jobs.click();
  await expect(area.getByRole("listitem")).toHaveCount(0);
  await expect(page).toHaveURL("/driver?view=deliveries");
  await expect(arabicStops.first()).toBeVisible();
  await expect(arabicTools).toBeVisible();
  await expect(page.getByRole("searchbox", { name: "أدخل رقم الطرد" })).toHaveCount(0);
  await offers.click();
  await expect(page).toHaveURL("/driver?view=available");
  await page.reload();
  await expect(area.getByRole("listitem")).toHaveCount(4);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("drivers combine and clear board filters and see their pickup distance", async ({ page }) => {
  await start(page, "Karam");
  await wholeDay(page);
  await openAvailable(page);
  await expect(cards(page)).toHaveCount(4);
  await expect(cards(page).first()).toContainText("Delivery window");
  const order = page.getByRole("combobox", { name: "Sort by" });
  await order.selectOption("highestPay");
  await expect(cards(page)).toHaveCount(4);
  const pay = await cards(page).getByRole("heading").allTextContents();
  const amounts = pay.map(label => Number(label.replace(/[^0-9.]/g, "")));
  expect(amounts).toEqual([...amounts].sort((a, b) => b - a));
  await button(work(page), "Filters").click();
  await page.getByLabel("Minimum earnings").fill("9999");
  await expect(cards(page)).toHaveCount(0);
  await button(work(page), "Clear filters").click();
  await page.getByLabel("Pickup town").selectOption("Dura");
  await page.getByLabel("Delivery town").selectOption("Beit Ummar");
  await expect(card(page, "Dar Home Goods", "Beit Ummar")).toBeVisible();
  await page.getByLabel("Max route length").fill("0");
  await expect(cards(page)).toHaveCount(0);
  await button(work(page), "Clear filters").click();
  await button(work(page), "Share my location").click();
  await button(page, "Pretend to drive").click();
  await expect(cards(page).first()).toContainText("Demo location");
  await order.selectOption("nearest");
  await page.getByLabel("Max km to first pickup").fill("500");
  await expect(cards(page)).toHaveCount(4);
  await page.getByLabel("Delivery day").selectOption("date");
  await page.getByLabel("Specific date").fill("2099-01-01");
  await expect(cards(page)).toHaveCount(0);
  await chooseLanguage(page, "ar");
  await expect(page.getByText("لا توجد طلبات مطابقة")).toBeVisible();
  await button(page, "مسح الفلاتر").click();
  await expect(page.getByRole("combobox", { name: "ترتيب حسب" })).toHaveValue("nearest");
  await expect(button(page, "مشاركة موقعي")).toBeVisible();
  await expect(page.getByText("إلى أول نقطة استلام")).toHaveCount(4);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("a muted driver rejects one job and takes a live offer without reloading", async ({ page: phone, context }) => {
  test.setTimeout(120_000);
  const dispatch = await context.newPage();
  await start(dispatch, "Hala");
  await wholeDay(dispatch);
  let id = "";
  await start(phone, "Karam");
  await openMyJobs(phone);
  await expect(assigned(phone).first()).toBeVisible();
  await test.step("without alerts he can browse and reject", async () => {
    await openAvailable(phone);
    await expect(button(work(phone), "Accept")).toHaveCount(4);
    const job = card(phone, "Dar Home Goods", "Beit Ummar");
    await expect(job.getByRole("heading", { name: /^You earn ₪\d+$/ })).toBeVisible();
    await expect(job).toContainText("Dar Home Goods · Dura");
    await expect(job).toContainText(/about \d+ km/);
    await button(job, "Reject").click();
    await expect(job).toHaveCount(0);
  });

  await test.step("a shop's new order reaches him by itself, without the customer's details", async () => {
    const merchant = await context.newPage();
    await start(merchant, "Sameer");
    id = await createOrder(merchant);
    await expect(cards(phone)).toHaveCount(4);
    await expect(phone.getByText("New delivery opportunity")).toHaveCount(0);
    const job = card(phone, "Khutwa Shoes", "Hebron");
    await expect(job).toContainText("ASAP");
    await expect(job).toContainText("Khutwa Shoes · Hebron");
    await expect(job).not.toContainText(/Store|Warehouse|Pinned spot/);
    // His own pay is the only amount he sees.
    expect((await job.innerText()).match(/₪/g)).toHaveLength(1);
    await expect(job).not.toContainText(/Test Buyer|Opposite|\d{7}|150/);
    await expect(dispatch.getByRole("heading", { name: "Finding a driver 5", exact: true })).toBeVisible();
    await expect(work(phone)).not.toContainText(id);
  });

  await test.step("accepted, it is one of his stops", async () => {
    await button(card(phone, "Khutwa Shoes", "Hebron"), "Accept").click();
    await told(phone, "Added to your stops");
    await expect(card(phone, "Khutwa Shoes", "Hebron")).toHaveCount(0);
    await expect(assigned(phone)).toHaveCount(0);
    await expect(dispatch.getByRole("heading", { name: "Finding a driver 4", exact: true })).toBeVisible();
    await openMyJobs(phone);
    await expect(assigned(phone).filter({ hasText: id })).toBeVisible();
  });

  await test.step("accepted work stays in Deliveries", async () => {
    await assigned(phone).filter({ hasText: id }).getByRole("button", { name: /Test Buyer/ }).click();
    await expect(phone).toHaveURL("/driver/stops/" + id);
    await expect(button(phone, "Picked up")).toBeVisible();
  });
});

test("one card holds three pickups, and rejecting it leaves them one by one", async ({ page }) => {
  await start(page, "Karam");
  await wholeDay(page);
  await threeShops(page);
  const trip = cards(page).filter({ hasText: "You earn ₪30 in total" });

  await test.step("the whole trip, with its total", async () => {
    // Karam has three eligible pickups today, each on its own card and in one combined trip.
    await openAvailable(page);
    await expect(cards(page)).toHaveCount(4);
    await expect(cards(page).first()).toContainText("You earn ₪30 in total");
    await expect(trip).toBeVisible();
    for (const shop of ["Khutwa Shoes", "Wasla Phone Accessories", "Dar Home Goods"]) await expect(trip).toContainText(shop);
    await expect(trip).toContainText("3 parcels · 4 stops");
    await expect(button(trip, "Accept all 3")).toBeVisible();
  });

  await test.step("rejected, each one is still there", async () => {
    await button(trip, "Reject").click();
    await expect(trip).toHaveCount(0);
    await expect(cards(page).getByRole("heading", { name: "You earn ₪10", exact: true })).toHaveCount(3);
  });

  await test.step("another driver takes all of it with one tap", async () => {
    await switchPerson(page, "Dana");
    // Dana can take the scheduled pickup as well.
    await openAvailable(page);
    await expect(cards(page)).toHaveCount(5);
    await button(trip, "Accept all 3").click();
    await told(page, "Added to your stops");
  });

  await test.step("and tomorrow's job today", async () => {
    await expect(cards(page)).toHaveCount(1);
    await expect(cards(page)).toContainText("You earn ₪45");
    await expect(cards(page)).toContainText("Tomorrow, 10:00");
    await accept(page).click();
    await expect(cards(page)).toHaveCount(0);
    await expect(work(page)).toContainText("No new work right now");
    await openMyJobs(page);
    for (const n of [1, 2, 3]) await expect(assigned(page).filter({ hasText: "ABU-200" + n })).toBeVisible();
    // The fourth job waits in his list under its own time.
    await expect(page.getByRole("heading", { name: /^Tomorrow, 10:00/ })).toBeVisible();
  });
});

test("the driver who answers second is told someone else took it", async ({ page: first, context }) => {
  await start(first, "Dana");
  await wholeDay(first);
  const second = await context.newPage();
  // This tab does not hear about the other one, as when two people tap at once.
  await second.addInitScript(() => {
    window.addEventListener("storage", event => event.stopImmediatePropagation(), true);
  });
  await start(second, "Karam");
  const [mine, theirs] = [first, second].map(page => card(page, "Dar Home Goods", "Beit Ummar"));
  for (const page of [first, second]) await openAvailable(page);
  await expect(theirs).toBeVisible();

  await button(mine, "Accept").click();
  await told(first, "Added to your stops");
  await button(theirs, "Accept").click();
  await told(second, "Someone else took it first");
  await expect(theirs).toHaveCount(0);
});

test("answering an old card shows the changed job and asks again", async ({ page }) => {
  await start(page, "Dana");
  await wholeDay(page);
  await openAvailable(page);
  const job = card(page, "Dar Home Goods", "Beit Ummar");
  await expect(job).toContainText("Large");
  // The shop has saved an edit but this tab has not received its storage event yet.
  await page.evaluate(key => {
    const state = JSON.parse(localStorage.getItem(key)!);
    const order = state.parcels.find((p: { status: string; shopId: string; hold: unknown }) =>
      p.status === "submitted" && !p.hold && p.shopId === "shop-home");
    order.size = "medium";
    state.revision++;
    localStorage.setItem(key, JSON.stringify(state));
  }, stateKey);
  await button(job, "Accept").click();
  await told(page, "This job changed");
  await expect(job).toContainText("Medium");
  await button(job, "Reject").click();
  await expect(job).toHaveCount(0);
});

test("a double tap takes one job and touches nothing that moves up", async ({ page }) => {
  await start(page, "Dana");
  await wholeDay(page);
  await openMyJobs(page);
  const stops = selections(page);
  await expect(button(page, "Select")).toBeVisible();
  await expect(stops).toHaveCount(0);
  await expect(button(page, "Select all")).toHaveCount(0);
  await button(page, "Select").click();
  await expect(stops.first()).toBeVisible();
  await expect(button(page, "Select all").first()).toBeVisible();
  const before = await stops.count();
  await button(page, "Done").click();
  await expect(stops).toHaveCount(0);
  // Opening the offers twice must not accept one or return to the stops.
  await available(page).dblclick();
  await expect(cards(page)).toHaveCount(4);
  // When the list shrinks, the next card can slide under the same finger.
  await accept(page).last().scrollIntoViewIfNeeded();
  for (const left of [3, 2, 1, 0]) {
    await accept(page).last().dblclick();
    await expect(cards(page)).toHaveCount(left);
  }
  await expect(work(page)).toContainText("No new work right now");
  await openMyJobs(page);
  // Four more to pick up, and nothing was marked as picked up.
  await button(page, "Select").click();
  await expect(stops).toHaveCount(before + 4);
});

test("alerts persist independently of location and link to new work", async ({ page, context }) => {
  await start(page, "Karam");
  await wholeDay(page);
  await openDriverLocation(page);
  await button(page.getByRole("dialog", { name: "Location" }), "Close").click();
  await page.goto("/driver?view=overview");
  await expect(alerts(page)).not.toBeChecked();
  await alerts(page).check();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.reload();
  await expect(alerts(page)).toBeChecked();
  const merchant = await context.newPage();
  await start(merchant, "Sameer");
  await createOrder(merchant);
  await page.getByText("New delivery opportunity", { exact: true }).click();
  await expect(page).toHaveURL("/driver?view=available");
  await expect(accept(page).first()).toBeVisible();
  await page.goto("/driver?view=overview");
  await alerts(page).uncheck();
  await openAvailable(page);
  await expect(accept(page).first()).toBeVisible();
});

test("opening a job from the route keeps a full page and a working way back", async ({ page }) => {
  await start(page, "Dana");
  await openMyJobs(page);
  await expect(assigned(page).first()).toBeVisible();
  const row = assigned(page).filter({ hasText: "ABU-1023" });
  await row.getByRole("button").first().click();
  await expect(page).toHaveURL("/driver/stops/ABU-1023");
  await expect(page.getByRole("heading", { level: 1, name: "Stop details" })).toBeVisible();
  await expect(page.getByRole("complementary", { name: "Stop details" })).toHaveCount(0);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("link", { name: "Back to Deliveries" }).click();
  await expect(row).toBeVisible();
  await page.goto("/driver?stop=ABU-1023");
  await expect(page).toHaveURL("/driver/stops/ABU-1023");
});
