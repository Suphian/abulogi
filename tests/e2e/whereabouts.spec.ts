import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { stateKey } from "../../src/data/storage";
import { assign, button, buyerLink, chooseLanguage, deliver, offlineTiles, start, stop } from "./helpers";

// A fixed morning, so "today by 12:00" is the same whenever the tests run.
const morning = new Date("2026-12-27T08:00:00Z");

/** Leaves the drivers one parcel each: Dana accepted ABU-1023, and Karam is on his way with ABU-1020. */
async function shortDay(page: Page) {
  await page.evaluate(key => {
    const state = JSON.parse(localStorage.getItem(key)!);
    state.parcels = state.parcels.filter((p: { id: string; assignee: { userId?: string } | null }) =>
      ["ABU-1020", "ABU-1023"].includes(p.id) || !["u-driver-1", "u-driver-2"].includes(p.assignee?.userId ?? ""));
    localStorage.setItem(key, JSON.stringify(state));
  }, stateKey);
}

async function recipient(context: BrowserContext, link: string) {
  const page = await context.newPage();
  await offlineTiles(page);
  await page.goto(link);
  return {
    page,
    main: page.getByRole("main"),
    title: page.getByRole("heading", { level: 1 }),
    place: page.getByRole("heading", { level: 2 }).first(),
    map: page.getByRole("group", { name: /^(Package location|موقع الطرد)$/ }),
    card: page.getByRole("region", { name: /^(Your driver|السائق)$/ }),
  };
}

test("the page follows the package while two drivers and dispatch work in other tabs", async ({ page, context }) => {
  test.setTimeout(180_000); // Four tabs, two deliveries.
  await context.clock.setFixedTime(morning);
  await start(page, "Hala");
  await shortDay(page);
  const { page: buyer, main, title, place, map, card } = await recipient(context, await buyerLink(page));
  await buyer.evaluate(() => { (window as { kept?: boolean }).kept = true; });
  const car = map.getByRole("button", { name: /^Driver ·/ });
  // The drivers' phone numbers and their other customer are nobody else's business.
  const nothingElse = async () => {
    const html = await main.innerHTML();
    expect(html).not.toMatch(/ABU-1020|Taffuh/);
    expect(html.replace(/\D/g, "")).not.toMatch(/59900000[45]/);
  };

  await expect(title).toHaveText("Pickup confirmed");
  await expect(place).toHaveText("At the shop");
  await expect(card).toContainText("Dana");
  await expect(main).toContainText("Arrives today by 12:00");
  await expect(map.getByRole("img", { name: "Bethlehem" })).toBeVisible();
  await nothingElse();

  // Dana still works and shares her position, but this page has nothing to do with her anymore.
  const dana = await context.newPage();
  await offlineTiles(dana);
  await start(dana, "Dana");
  await stop(dana, "ABU-1023");
  if (await dana.evaluate(() => matchMedia("(width < 64rem)").matches)) {
    await dana.getByText("More actions", { exact: true }).click();
  }
  await button(dana, "Cancel pickup").click();
  await button(dana.getByRole("dialog", { name: "Cancel pickup?" }), "Cancel pickup").click();
  await expect(title).toHaveText("Finding a driver");
  await expect(place).toHaveText("At the shop");
  await expect(main).not.toContainText(/Arrives|Dana/);
  for (const hers of [card, car]) await expect(hers).toHaveCount(0);
  await nothingElse();

  await assign(page, "Karam");
  await expect(title).toHaveText("Pickup confirmed");
  await expect(main).toContainText("Arrives today by 12:00");
  await expect(card).toContainText("Karam");

  const karam = await context.newPage();
  await offlineTiles(karam);
  await start(karam, "Karam");
  await stop(karam, "ABU-1023");
  await button(karam, "Picked up").click();
  await expect(title).toHaveText("Picked up");
  await expect(place).toHaveText("With the driver");
  await expect(map).toHaveCount(0);

  await button(karam, "Start delivery").click();
  await expect(title).toHaveText("On the way");
  await expect(place).toHaveText("1 stop before you");
  await expect(map.getByRole("img", { name: "Beit Jala" })).toBeVisible();
  await expect(car).toHaveCount(0);
  await nothingElse();

  await stop(karam, "ABU-1020");
  await deliver(karam, 230, "MAP-230");
  await expect(place).toHaveText("You’re next");
  await expect(map.getByRole("img", { name: "You" })).toBeVisible();
  await expect(map.getByText("Driver positions are simulated")).toBeVisible();
  // The words are there whether the map loads or not. Here it never does.
  await expect(map.getByRole("status")).toHaveText("Map unavailable", { timeout: 20_000 });
  const before = await car.boundingBox();
  await expect.poll(() => car.boundingBox()).not.toEqual(before);
  await nothingElse();

  await stop(karam, "ABU-1023");
  await deliver(karam, 120, "MAP-120");
  await expect(title).toHaveText("Delivered");
  await expect(place).toHaveText("Delivered in Beit Jala");
  for (const over of [map, card]) await expect(over).toHaveCount(0);
  await nothingElse();
  expect(await buyer.evaluate(() => (window as { kept?: boolean }).kept)).toBe(true);
});

test("the first screen of a small phone says what is happening, where it is and when it arrives", async ({ page, context }) => {
  await context.clock.setFixedTime(morning);
  await start(page, "Hala");
  const { page: buyer, title, place, map, card } = await recipient(context, await buyerLink(page));
  await buyer.setViewportSize({ width: 360, height: 640 });
  const answer = button(buyer, /^(Confirm availability|تأكيد توفّري للاستلام)$/);
  const [shop, history] = [/^(Shop|المتجر)$/, /^(Tracking history|حركة الطرد)$/].map(name => buyer.getByText(name).first());
  for (const [lang, arrives] of [["en", "Arrives today by 12:00"], ["ar", "يصل اليوم قبل 12:00"]] as const) {
    await chooseLanguage(buyer, lang);
    await buyer.evaluate(() => scrollTo(0, 0));
    for (const part of [title, buyer.getByText(arrives), place, map, card, answer]) await expect(part).toBeInViewport({ ratio: 1 });
    // Below that: who brings it, what they need to know, and the details.
    const tops = await Promise.all([title, place, map, card, answer, shop, history].map(async part => (await part.boundingBox())!.y));
    expect(tops).toEqual([...tops].sort((a, b) => a - b));
    expect(await buyer.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  }
});

test("the shop and the driver never get the recipient's private link", async ({ page, context }) => {
  await context.clock.setFixedTime(morning);
  await start(page, "Hala");
  const token = (await buyerLink(page)).split("/").pop()!;
  for (const [person, path] of [["Omar", "/shop/shipments/ABU-1023"], ["Dana", "/driver/stops/ABU-1023"]] as const) {
    const tab = await context.newPage();
    await offlineTiles(tab);
    await start(tab, person);
    for (const place of [path, "/messages"]) {
      await tab.goto(place);
      await expect(tab.getByRole("main")).toContainText(place === path ? "ABU-1023" : /./);
      expect(await tab.content(), person + " " + place).not.toContain(token);
    }
  }
});

test("a driver is told that the next customer can see them", async ({ page }) => {
  await offlineTiles(page);
  await start(page, "Dana");
  if (await page.evaluate(() => matchMedia("(width < 64rem)").matches)) {
    await button(page, "Trip options").click();
    await page.getByRole("menuitem", { name: "Location" }).click();
  } else await button(page, "Location").click();
  await expect(page.getByRole("dialog", { name: "Location" })).toContainText("The next customer can see you on a map.");
});
