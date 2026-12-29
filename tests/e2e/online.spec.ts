import { expect, test, type Locator, type Page } from "@playwright/test";
import { stateKey } from "../../src/data/storage";
import { button, createOrder, offlineTiles, start, stop, switchPerson, wholeDay } from "./helpers";

const work = (page: Page) => page.getByRole("region", { name: "New work" });
const online = (page: Page) => page.getByRole("switch", { name: "Online", exact: true });
const cards = (page: Page) => work(page).getByRole("listitem");
// One parcel's own card. A longer trip can hold the same parcel too.
const card = (page: Page, from: string, to: string) =>
  cards(page).filter({ hasText: from, has: page.getByText(to, { exact: true }) }).filter({ hasNotText: "in total" });
const accept = (page: Page) => cards(page).getByRole("button", { name: /^Accept/ });
const showAll = (page: Page) => button(work(page), "Show all").click();
const told = (page: Page, text: string) => expect(page.getByText(text, { exact: true })).toBeVisible();

// The drivers sit beside the list on a laptop, and on a page of their own on a phone.
async function openTeam(page: Page) {
  await page.goto("/dispatch?driver=all");
  const wide = (page.viewportSize()?.width ?? 0) >= 1024;
  const team = page.getByRole(wide ? "complementary" : "dialog", { name: "Drivers" });
  await expect(team).toBeVisible();
  return team;
}

function driver(team: Locator, name: string, status: "Online" | "Offline") {
  return team.getByRole("button", { name: new RegExp(name + " " + status) });
}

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

test("a driver goes online, rejects one job, takes a new one and keeps it offline", async ({ page: phone, context }) => {
  test.setTimeout(120_000);
  const dispatch = await context.newPage();
  await start(dispatch, "Hala");
  await wholeDay(dispatch);
  const team = await openTeam(dispatch);
  let id = "";

  await test.step("offline, Karam sees no work", async () => {
    await start(phone, "Dana");
    await expect(online(phone)).toBeChecked();
    await expect(driver(team, "Dana", "Online")).toBeVisible();
    await told(dispatch, "Online 1");
    // Signing out puts Dana offline.
    await switchPerson(phone, "Karam");
    await expect(driver(team, "Dana", "Offline")).toBeVisible();
    await expect(driver(team, "Karam", "Offline")).toBeVisible();
    await expect(online(phone)).not.toBeChecked();
    await expect(work(phone)).toContainText("Offline");
    await expect(cards(phone)).toHaveCount(0);
    await told(dispatch, "Online 0");
    await told(dispatch, "Finding a driver 4");
  });

  await test.step("online, he sees the best job above his next stop, opens the rest and rejects one", async () => {
    await online(phone).check();
    await expect(driver(team, "Karam", "Online")).toBeVisible();
    await expect(work(phone)).toContainText("4 new jobs");
    await expect(cards(phone)).toHaveCount(1);
    await showAll(phone);
    const job = card(phone, "Dar Home Goods", "Beit Ummar");
    await expect(job.getByRole("heading", { name: /^You earn ₪\d+$/ })).toBeVisible();
    await expect(job).toContainText("Dar Home Goods · Dura");
    await expect(job).toContainText(/about \d+ km/);
    await button(job, "Reject").click();
    await expect(job).toHaveCount(0);
    await expect(work(phone)).toContainText("3 new jobs");
  });

  await test.step("a shop's new order reaches him by itself, without the customer's details", async () => {
    const merchant = await context.newPage();
    await start(merchant, "Sameer");
    id = await createOrder(merchant);
    const job = card(phone, "Khutwa Shoes", "Hebron");
    await expect(job).toContainText("ASAP");
    await expect(job).toContainText("Khutwa Shoes · Hebron");
    await expect(job).not.toContainText(/Store|Warehouse|Pinned spot/);
    // His own pay is the only amount he sees.
    expect((await job.innerText()).match(/₪/g)).toHaveLength(1);
    await expect(job).not.toContainText(/Test Buyer|Opposite|\d{7}|150/);
    await told(dispatch, "Finding a driver 5");
    await expect(phone.getByRole("checkbox", { name: "Select " + id })).toHaveCount(0);
  });

  await test.step("accepted, it is one of his stops", async () => {
    await button(card(phone, "Khutwa Shoes", "Hebron"), "Accept").click();
    await told(phone, "Added to your stops");
    await expect(card(phone, "Khutwa Shoes", "Hebron")).toHaveCount(0);
    await expect(phone.getByRole("checkbox", { name: "Select " + id })).toBeVisible();
    await told(dispatch, "Finding a driver 4");
    await button(work(phone), "Show less").click();
    await expect(cards(phone)).toHaveCount(1);
  });

  await test.step("offline again, he keeps it", async () => {
    await online(phone).uncheck();
    await expect(driver(team, "Karam", "Offline")).toBeVisible();
    await expect(work(phone)).toContainText("Go online to get new work");
    await expect(cards(phone)).toHaveCount(0);
    await stop(phone, id);
    await expect(button(phone, "Picked up")).toBeVisible();
  });
});

test("one card holds three pickups, and rejecting it leaves them one by one", async ({ page }) => {
  await start(page, "Karam");
  await wholeDay(page);
  await threeShops(page);
  await online(page).check();
  const trip = cards(page).filter({ hasText: "You earn ₪30 in total" });

  await test.step("the whole trip, with its total", async () => {
    // The best card is on top. The rest wait behind one tap, because he already has stops.
    await expect(cards(page)).toHaveCount(1);
    await expect(trip).toBeVisible();
    for (const shop of ["Khutwa Shoes", "Wasla Phone Accessories", "Dar Home Goods"]) await expect(trip).toContainText(shop);
    await expect(trip).toContainText("3 parcels · 4 stops");
    await expect(button(trip, "Accept all 3")).toBeVisible();
    await showAll(page);
  });

  await test.step("rejected, each one is still there", async () => {
    await button(trip, "Reject").click();
    await expect(trip).toHaveCount(0);
    await expect(cards(page).getByRole("heading", { name: "You earn ₪10", exact: true })).toHaveCount(3);
  });

  await test.step("another driver takes all of it with one tap", async () => {
    await switchPerson(page, "Dana");
    await online(page).check();
    await button(trip, "Accept all 3").click();
    await told(page, "Added to your stops");
    for (const n of [1, 2, 3]) await expect(page.getByRole("checkbox", { name: "Select ABU-200" + n })).toBeVisible();
  });

  await test.step("and tomorrow's job today", async () => {
    await expect(cards(page)).toHaveCount(1);
    await expect(cards(page)).toContainText("You earn ₪45");
    await expect(cards(page)).toContainText("Tomorrow, 10:00");
    await accept(page).click();
    await expect(cards(page)).toHaveCount(0);
    // It waits in his list under its own time.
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
  await online(second).check();
  const [mine, theirs] = [first, second].map(page => card(page, "Dar Home Goods", "Beit Ummar"));
  for (const page of [first, second]) await showAll(page);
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
  await showAll(page);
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
  const stops = page.getByRole("checkbox", { name: /^Select ABU-/ });
  await expect(stops.first()).toBeVisible();
  const before = await stops.count();
  await expect(work(page)).toContainText("4 new jobs");
  // "Show all" moves down, and a card takes its place under the finger.
  await button(work(page), "Show all").dblclick();
  await expect(cards(page)).toHaveCount(4);
  await expect(work(page)).toContainText("4 new jobs");
  // The page slides back when the list gets shorter, and then the next stop moves up.
  await accept(page).last().scrollIntoViewIfNeeded();
  for (const left of ["3 new jobs", "2 new jobs", "1 new job", "No new work right now"]) {
    await accept(page).last().dblclick();
    await expect(work(page)).toContainText(left);
  }
  await expect(online(page)).toBeChecked();
  // Four more to pick up, and nothing was marked as picked up.
  await expect(stops).toHaveCount(before + 4);
});

test("going online offers location sharing without forcing it", async ({ page }) => {
  await start(page, "Dana");
  const dialog = page.getByRole("dialog", { name: "Location" });
  await online(page).uncheck();
  await online(page).check();
  // She already shares it, so there is nothing to ask.
  await expect(accept(page).first()).toBeVisible();
  await expect(dialog).toHaveCount(0);

  if (await page.evaluate(() => matchMedia("(width < 64rem)").matches)) {
    await button(page, "Trip options").click();
    await page.getByRole("menuitem", { name: "Location", exact: true }).click();
  } else await button(page, "Location").click();
  await button(dialog, "Stop sharing").click();
  await button(dialog, "Close").click();
  await online(page).uncheck();
  await online(page).check();
  await expect(dialog.getByText("Share your location to get work near you.")).toBeVisible();
  await button(dialog, "Close").click();
  await expect(online(page)).toBeChecked();
  await expect(accept(page).first()).toBeVisible();
});
