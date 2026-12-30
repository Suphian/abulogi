import { expect, test as base, type Locator, type Page } from "@playwright/test";
import { stateKey } from "../../src/data/storage";
import {
  assign, button, chooseLanguage, createOrder, field, fillOrder, goToStep, offlineTiles, pinAddress, start, stop, switchPerson, trackingNumber,
} from "./helpers";

// Chrome only draws the map without a graphics card when it is told to.
const test = base.extend<object, { launchOptions: object }>({
  launchOptions: [async ({ browserName }, provide) => {
    await provide(browserName === "chromium" ? { args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] } : {});
  }, { scope: "worker" }],
});

const draftKey = "abulogi.draft.shop-shoes.u-shop-shoes.new";
const dialog = (page: Page, name: string) => page.getByRole("dialog", { name, exact: true });
const facts = (page: Page) => page.getByRole("main").getByRole("definition");
/** What stands beside a label. */
const fact = (page: Page, label: string) => page.getByRole("main").getByText(label, { exact: true }).locator("+ dd");
/** Either end of the trip on the form. The map inside has the same name, but no pin button. */
const end = (page: Page, name: "Pick up from" | "Deliver to") => page.getByRole("group", { name, exact: true })
  .filter({ has: page.getByRole("button", { name: /^(Pin this location|Change)$/ }) });
/** The menu with the saved locations. Its name says which one is chosen. */
const chosen = (page: Page) => button(page, /^Pick up from ./);
const option = (page: Page, name: string) => page.getByRole("menuitem", { name, exact: true });

/** Opens the map from its button, and pastes a link instead of moving it. */
async function pin(page: Page, scope: Locator, title: string, link: string) {
  await button(scope, /^(Pin this location|Change)$/).click();
  const map = dialog(page, title);
  await field(map, "Or paste a map link").fill(link);
  await button(map, "Confirm location").click();
  await expect(map).toHaveCount(0);
  await expect(scope.getByText("Pinned", { exact: true })).toBeVisible();
}

async function create(page: Page) {
  await button(page, "Create parcel").click();
  await expect(page).toHaveURL(/\/shop\/shipments\/ABU-\d+$/);
  return new URL(page.url()).pathname.split("/").pop()!;
}

async function openContacts(page: Page, buyer: string) {
  const summary = page.locator("details:not([open]) > summary").filter({ hasText: buyer });
  await expect(summary.or(page.getByRole("link", { name: "Open map" }))).toBeVisible();
  if (await summary.isVisible()) await summary.click();
}

async function openList(page: Page) {
  await page.goto("/shop/settings");
  await expect(button(page, "Add a location")).toBeVisible();
}

async function choose(page: Page, place: string, action: string) {
  await button(page, "Options for " + place).click();
  await option(page, action).click();
}

test("a pickup added and edited on the route reaches dispatch and the driver, never the buyer", async ({ page }) => {
  test.slow();
  await offlineTiles(page);
  await page.clock.setFixedTime(new Date("2026-12-27T08:00:00Z"));
  await start(page, "Sameer");
  await fillOrder(page);
  await goToStep(page, "Route");
  await expect(chosen(page)).toHaveAccessibleName("Pick up from Store · Hebron");
  await chosen(page).click();
  await option(page, "Add a location").click();
  const add = dialog(page, "Add a location");
  await button(add, "Save location").click();
  await expect(field(add, "Name")).toBeFocused();
  await button(add, "Home").click();
  await expect(add.getByText("This field is required.")).toHaveCount(0);
  await pin(page, add, "Map pin", "31.507, 35.027");
  await expect(add.getByRole("combobox", { name: "Town or neighborhood" })).toHaveCount(0);
  await expect(add.getByText("Dura", { exact: true })).toBeVisible();
  await expect(field(add, "Landmark Optional")).toHaveCount(0);
  await button(add, "Save location").click();
  await expect(add).toHaveCount(0);

  await expect(chosen(page)).toHaveAccessibleName("Pick up from Home · Dura");
  await button(page, "Edit Home").click();
  const edit = dialog(page, "Edit location");
  await expect(field(edit, "Name")).toHaveValue("Home");
  await expect(edit.getByText("Dura", { exact: true })).toBeVisible();
  await expect(field(edit, "Landmark Optional")).toHaveCount(0);
  await pin(page, edit, "Map pin", "https://www.google.com/maps?q=31.5297,35.0533");
  await button(edit, "Save location").click();
  await expect(edit).toHaveCount(0);
  await expect(button(page, "Edit Home")).toBeFocused();
  // The corrected place stays selected and nothing typed before is lost.
  await expect(chosen(page)).toHaveAccessibleName("Pick up from Home · Taffuh");
  await expect(field(page, "Buyer name")).toHaveValue("Test Buyer");
  await goToStep(page, "Payment");
  await expect(field(page, "Item price")).toHaveValue("150");
  const id = await create(page);
  if (await page.evaluate(() => matchMedia("(width < 64rem)").matches)) {
    await page.getByText("Share tracking", { exact: true }).click();
  }
  const number = await page.getByRole("link", { name: trackingNumber }).innerText();
  await expect(chosen(page)).toHaveAccessibleName("Pick up from Home · Taffuh");
  await openList(page);
  await expect(button(page, "Edit Home")).toHaveCount(1);
  await button(page, "Edit Home").click();
  await field(edit, "Landmark Optional").fill("Opposite the park");
  await button(edit, "Save location").click();
  await expect(edit).toHaveCount(0);

  await switchPerson(page, "Hala");
  await page.goto("/dispatch?view=map");
  await expect(button(page.getByRole("group", { name: "Day map" }), /^Khutwa Shoes · 1 parcel · Home/)).toBeVisible();
  await page.goto("/dispatch/parcels/" + id);
  await expect(facts(page).filter({ hasText: /^Home · Taffuh$/ })).toBeVisible();
  const buyerPage = await page.getByRole("link", { name: "Open buyer page" }).getAttribute("href");
  await assign(page, "Karam");

  await switchPerson(page, "Karam");
  await stop(page, id);
  // The saved landmark belongs to the pickup alone.
  await expect(fact(page, "Pick up from")).toHaveText(/^Home · Taffuh\s*Opposite the park$/);
  await expect(page.getByRole("link", { name: "Navigate" })).toHaveAttribute("href", /destination=31\.5297%2C35\.0533/);
  await page.getByText("More actions", { exact: true }).click();
  await expect(fact(page, "Deliver to")).toHaveText("Hebron");
  await expect(page.getByRole("link", { name: "Street View" }))
    .toHaveAttribute("href", /map_action=pano&viewpoint=31\.5297%2C35\.0533/);

  // The driver agreed to this place, so the shop can no longer change it.
  await switchPerson(page, "Sameer");
  await page.goto("/shop/shipments/" + id);
  await expect(facts(page).filter({ hasText: /^Home · Taffuh$/ })).toBeVisible();
  await expect(chosen(page)).toHaveCount(0);

  const digits = number.replace(/\D/g, "");
  // Neither the buyer's private page nor the public one gives the location away.
  for (const path of [buyerPage!, "/track/" + digits]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 }).locator("..").getByText(number, { exact: true })).toBeVisible();
    if (path === buyerPage) await expect(fact(page, "Address")).toHaveText("Hebron");
    const seen = await page.content();
    for (const secret of ["Opposite the park", "Home · Taffuh", "31.5297", "35.0533"]) expect(seen).not.toContain(secret);
  }
});

test("both ends can be pinned for one parcel, and a pinned pickup joins the list only when saved", async ({ page }) => {
  await offlineTiles(page);
  await start(page, "Sameer");
  await fillOrder(page);
  await goToStep(page, "Route");
  // Clear the sample delivery pin to check both controls before either end has a pin.
  await button(end(page, "Deliver to"), "Remove pin").click();
  const first = page.locator("form").getByRole("button", { name: "Pin this location" });
  await expect(first).toHaveCount(2);
  const name = (await field(page, "Buyer name").boundingBox())!;
  for (const pin of await first.all()) expect((await pin.boundingBox())!.y).toBeLessThan(name.y);

  await pin(page, end(page, "Pick up from"), "Pick up from", "31.5391, 35.0492");
  await expect(button(page, "Edit Store")).toHaveCount(0);
  await pin(page, end(page, "Deliver to"), "Deliver to", "31.5123, 35.0911");
  await page.reload();
  for (const side of ["Pick up from", "Deliver to"] as const) {
    await expect(end(page, side).getByText("Pinned", { exact: true })).toBeVisible();
  }
  await goToStep(page, "Payment");
  await create(page);
  await expect(chosen(page)).toHaveAccessibleName("Pick up from Pinned spot");
  await openContacts(page, "Test Buyer");
  await expect(page.getByRole("link", { name: "Open map" })).toHaveAttribute("href", /31\.5123%2C35\.0911/);

  await chosen(page).click();
  await expect(page.getByRole("menuitemcheckbox")).toHaveText([/^Store/, /^Warehouse/]);
  await option(page, "Save this location").click();
  const add = dialog(page, "Add a location");
  await expect(add.getByText("Pinned", { exact: true })).toBeVisible();
  await field(add, "Name").fill("Taxi stand");
  await expect(add.getByRole("combobox", { name: "Town or neighborhood" })).toHaveCount(0);
  await expect(add.getByText("Taffuh", { exact: true })).toBeVisible();
  await button(add, "Save location").click();
  await expect(chosen(page)).toHaveAccessibleName("Pick up from Taxi stand · Taffuh");
  await page.goto("/shop/new");
  await chosen(page).click();
  await expect(page.getByRole("menuitemcheckbox")).toHaveText([/^Store/, /^Warehouse/, /^Taxi stand/]);
});

test("a customer's address is pinned the same way, and the pin comes along to a new parcel", async ({ page }) => {
  await offlineTiles(page);
  await start(page, "Sameer");
  await page.goto("/shop/customers");
  await button(page, "Add customer").click();
  const add = dialog(page, "Add customer");
  await field(add, "Name").fill("Sample Customer");
  await field(add, "Phone").fill("0569000997");
  await add.getByText("Address", { exact: true }).click();
  await pin(page, add, "Map pin", "31.5123, 35.0911");
  await button(add, "Save").click();
  await expect(add).toHaveCount(0);

  await page.goto("/shop/new");
  const to = end(page, "Deliver to");
  const customer = async (name: string, option: string | RegExp = name) => {
    await field(page, "Buyer name").fill(name);
    await page.getByRole("option", { name: option }).click();
  };
  await expect(button(to, "Pin this location")).toBeVisible();
  await customer("Sample Customer");
  await expect(to.getByText("Pinned", { exact: true })).toBeVisible();
  // It leaves with them. A spot pinned for this parcel stays, even when the next customer has a pin too.
  await customer("Aya", /0122/);
  await expect(button(to, "Pin this location")).toBeVisible();
  await pin(page, to, "Deliver to", "31.5391, 35.0492");
  await customer("Kareem", /0131/);
  await expect(to.getByText("Pinned", { exact: true })).toBeVisible();
  await goToStep(page, "Parcel");
  await field(page, "Weight").fill("0.9");
  await goToStep(page, "Payment");
  await field(page, "Item price").fill("150");
  await create(page);
  await openContacts(page, "Kareem");
  await expect(page.getByRole("link", { name: "Open map" })).toHaveAttribute("href", /31\.5391%2C35\.0492/);
});

test("the map waits for the merchant, with their own location refused and then allowed", async ({ page, context }) => {
  test.slow(); // The map is drawn without a graphics card.
  await offlineTiles(page);
  // One tile with an empty layer. The map is live, and nothing waits for the tile server.
  await page.route("https://tiles.openfreemap.org/test/**", route => route.fulfill({
    headers: { "Access-Control-Allow-Origin": "*" }, contentType: "application/x-protobuf",
    body: Buffer.from([0x1a, 0x0c, 0x0a, 0x05, ...Buffer.from("water"), 0x28, 0x80, 0x20, 0x78, 0x02]),
  }));
  await start(page, "Sameer");
  await page.goto("/shop/new");
  const side = end(page, "Deliver to"), map = dialog(page, "Deliver to");
  const confirm = button(map, "Confirm location"), locate = button(map, "Use my location");
  const ready = map.locator('[role=group][aria-busy="false"]');
  const pinned = async () => {
    const text = await page.evaluate(key => JSON.parse(sessionStorage.getItem(key)!).fields.mapPin as string, draftKey);
    const [lat, lng] = text.split(", ").map(Number);
    return { lat, lng };
  };

  await button(side, "Pin this location").click();
  await expect(ready).toBeVisible({ timeout: 30_000 });
  // Opening it chooses nothing. The merchant may be in a taxi.
  await expect(confirm).toBeDisabled();
  await locate.click();
  await expect(map.getByText("Can’t get your location. Move the map to the right spot.")).toBeVisible();
  await expect(confirm).toBeDisabled();
  const box = (await ready.boundingBox())!;
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - 40, y + 30, { steps: 5 });
  await page.mouse.move(x - 80, y + 60, { steps: 5 });
  await page.mouse.up();
  await expect(confirm).toBeEnabled();
  await confirm.click();
  await expect(side.getByText("Pinned", { exact: true })).toBeVisible();
  // The map went left and down, so the pin stands further east and north than the shop's town.
  const moved = await pinned();
  expect(moved.lng).toBeGreaterThan(35.0998);
  expect(moved.lat).toBeGreaterThan(31.5326);

  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: 31.5075, longitude: 35.0272 });
  // Safari remembers the refusal until the page is opened again. The pin is still there.
  await page.reload();
  await button(side, "Change").click();
  await expect(ready).toBeVisible({ timeout: 30_000 });
  await locate.click();
  await expect(map.getByText("Move the map until the pin is on the spot.")).toBeVisible();
  await expect(locate).toBeEnabled();
  await confirm.click();
  await expect.poll(pinned).toEqual({ lat: 31.5075, lng: 35.0272 });
  await button(side, "Remove pin").click();
  await expect(button(side, "Pin this location")).toBeFocused();
});

test("Shop settings keeps the locations, and parcels already created keep theirs", async ({ page }) => {
  await offlineTiles(page);
  await start(page, "Sameer");
  const id = await createOrder(page);
  await openList(page);
  await button(page, "Add a location").click();
  const add = dialog(page, "Add a location");
  await button(add, "Home").click();
  await button(add, "Save location").click();
  await expect(button(add, "Pin this location")).toBeFocused();
  await expect(add.getByText("Pin the pickup location.")).toBeVisible();
  await pin(page, add, "Map pin", "31.778, 35.23");
  await expect(add.getByText("We don’t pick up here. Move the pin.")).toBeVisible();
  await button(add, "Save location").click();
  await expect(button(add, "Change")).toBeFocused();
  await pin(page, add, "Map pin", "31.507, 35.027");
  await expect(add.getByText("Dura", { exact: true })).toBeVisible();
  await field(add, "Landmark Optional").fill("Blue door by the school");
  await button(add, "Save location").click();
  await expect(add).toHaveCount(0);
  const main = page.getByRole("main");
  await expect(main.getByText("Dura · Blue door by the school", { exact: true })).toBeVisible();
  await expect(main.getByText("Not pinned", { exact: true })).toHaveCount(0);
  await choose(page, "Home", "Make default");
  await page.goto("/shop/new");
  await expect(chosen(page)).toHaveAccessibleName("Pick up from Home · Dura");
  await button(page, "Edit Home").click();
  const edit = dialog(page, "Edit location");
  await field(edit, "Name").fill("My house");
  await button(edit, "Save location").click();
  await expect(chosen(page)).toHaveAccessibleName("Pick up from My house · Dura");
  await page.reload();
  await expect(button(page, "Edit My house")).toBeVisible();
  await openList(page);
  await expect(main.getByText("Dura · Blue door by the school", { exact: true })).toBeVisible();
  await expect(button(page, "Edit Home")).toHaveCount(0);

  // A correction reaches a parcel that still waits for a driver. Removing the location does not.
  await button(page, "Edit Store").click();
  await field(edit, "Name").fill("Main shop");
  await button(edit, "Save location").click();
  await expect(edit).toHaveCount(0);
  await page.goto("/shop/shipments/" + id);
  await expect(chosen(page)).toHaveAccessibleName("Pick up from Main shop · Hebron");
  await openList(page);
  for (const place of ["Main shop", "Warehouse"]) {
    await choose(page, place, "Remove");
    await button(dialog(page, `Remove ${place}?`), "Remove").click();
    await expect(button(page, "Options for " + place)).toHaveCount(0);
  }
  await expect(button(page, "Edit My house")).toBeVisible();
  await expect(button(page, "Options for My house")).toHaveCount(0);
  await page.goto("/shop/shipments/" + id);
  await expect(chosen(page)).toHaveAccessibleName("Pick up from Main shop · Hebron");

  await switchPerson(page, "Omar");
  await openList(page);
  await expect(button(page, /^Options for/)).toHaveCount(2);
  await expect(main.getByText("Blue door by the school")).toHaveCount(0);
});

test("one shop's two locations are two stops, for dispatch and for the driver", async ({ page }) => {
  await offlineTiles(page);
  await start(page, "Hala");
  await page.goto("/dispatch?view=map");
  const main = page.getByRole("main");
  await expect(button(main.getByRole("group", { name: "Day map" }), /^Khutwa Shoes · 1 parcel · Warehouse/)).toBeVisible();
  await switchPerson(page, "Dana");
  await page.goto("/driver?view=deliveries");
  for (const name of ["Store", "Warehouse"]) {
    await expect(main.getByRole("region", { name: "Wasla Phone Accessories · " + name, exact: true })).toBeVisible();
  }
  await stop(page, "ABU-1039");
  await expect(fact(page, "Pick up from")).toContainText("Warehouse · Beit Jala");
  await stop(page, "ABU-1033");
  await expect(fact(page, "Pick up from")).toContainText("Store · Bethlehem");
});

test("moving a saved pickup pin lets the merchant correct old directions", async ({ page }) => {
  await offlineTiles(page);
  await start(page, "Sameer");
  await page.goto("/shop/new");
  await button(page, "Edit Store").click();
  const edit = dialog(page, "Edit location");
  const directions = field(edit, "Saved directions");
  await expect(directions).toHaveCount(0);
  await pin(page, edit, "Map pin", "31.507, 35.027");
  await expect(directions).toHaveValue(/.+/);
  await directions.fill("By the library");
  await button(edit, "Save location").click();
  await expect(edit).toHaveCount(0);
  await openList(page);
  await expect(page.getByText("Dura · By the library", { exact: true })).toBeVisible();
});

test("an older pickup without a pin keeps its locality while the shop corrects its landmark", async ({ page }) => {
  await offlineTiles(page);
  await start(page, "Sameer");
  await openList(page);
  await page.evaluate(key => {
    const state = JSON.parse(localStorage.getItem(key)!);
    const shop = state.shops.find((s: { id: string }) => s.id === "shop-shoes");
    delete shop.pickupPlaces[0].at;
    localStorage.setItem(key, JSON.stringify(state));
  }, stateKey);
  await page.reload();
  await expect(page.getByText("Not pinned", { exact: true })).toBeVisible();
  await page.goto("/shop/new");
  await button(page, "Edit Store").click();
  const edit = dialog(page, "Edit location");
  await expect(edit.getByText("Hebron", { exact: true })).toBeVisible();
  await field(edit, "Landmark").clear();
  await button(edit, "Save location").click();
  await expect(field(edit, "Landmark")).toBeFocused();
  await field(edit, "Landmark").fill("Beside the library");
  await button(edit, "Save location").click();
  await expect(edit).toHaveCount(0);
  await openList(page);
  await expect(page.getByText("Hebron · Beside the library", { exact: true })).toBeVisible();
  await expect(page.getByText("Not pinned", { exact: true })).toBeVisible();
});

test("parcels and a draft saved before pickup locations still open", async ({ page }) => {
  await offlineTiles(page);
  await start(page, "Sameer");
  await page.goto("/shop/new");
  await expect(chosen(page)).toBeVisible();
  await page.evaluate(({ draftKey, stateKey }) => {
    const state = JSON.parse(localStorage.getItem(stateKey)!);
    for (const shop of state.shops) delete shop.pickupPlaces;
    for (const parcel of state.parcels) delete parcel.pickup;
    localStorage.setItem(stateKey, JSON.stringify(state));
    sessionStorage.setItem(draftKey, JSON.stringify({ submitKey: "old-draft", fields: {
      name: "Test Buyer", phone: "0569000999", areaId: "hebron", locality: "Hebron", landmark: "Sample shop",
      mapPin: "https://maps.app.goo", contents: "Running shoes", size: "small",
      invoiceNumber: "", payment: "on_delivery", itemAgorot: "150", feeAgorot: "20", prepaidAgorot: "",
    } }));
  }, { draftKey, stateKey });
  await page.reload();
  await expect(field(page, "Buyer name")).toHaveValue("Test Buyer");
  // The shop's address is its first location. A half-typed link leaves the pin to be set.
  await expect(chosen(page)).toHaveAccessibleName("Pick up from Khutwa Shoes · Hebron");
  await expect(button(end(page, "Deliver to"), "Pin this location")).toBeVisible();
  await pinAddress(page);
  // It is from before the weight, too.
  await goToStep(page, "Parcel");
  await field(page, "Weight").fill("0.9");
  await goToStep(page, "Payment");
  await create(page);
  await expect(chosen(page)).toHaveAccessibleName("Pick up from Khutwa Shoes · Hebron");
  await openList(page);
  await expect(button(page, "Edit Khutwa Shoes")).toBeVisible();
  await switchPerson(page, "Dana");
  await expect(page.locator(".ui-next-task").getByText("Wasla Phone Accessories", { exact: true })).toBeVisible();
});

test("pinning and saving read in Arabic and fit a small phone", async ({ page }) => {
  await offlineTiles(page);
  if (page.viewportSize()!.width < 600) await page.setViewportSize({ width: 360, height: 740 });
  await start(page, "Sameer", "ar");
  await page.goto("/shop/new");
  const from = button(page, /^الاستلام من ./);
  const check = async (scope: Locator) => {
    expect((await scope.innerText()).replace("English", "")).not.toMatch(/[A-Za-z]{2}/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  };
  await expect(from).toHaveAccessibleName("الاستلام من المتجر · الخليل");
  await from.click();
  await check(page.getByRole("menu"));
  await option(page, "إضافة موقع استلام").click();
  const add = dialog(page, "إضافة موقع استلام");
  await check(add);
  await button(add, "البيت").click();
  await button(add, "حفظ الموقع").click();
  await expect(button(add, "تحديد الموقع على الخريطة")).toBeFocused();
  await expect(add.getByText("حدّد موقع الاستلام على الخريطة.")).toBeVisible();
  await button(add, "تحديد الموقع على الخريطة").click();
  const map = dialog(page, "الموقع على الخريطة");
  await expect(map.getByText("الخريطة غير متاحة")).toBeVisible({ timeout: 20_000 });
  await field(map, "أو الصق رابط خريطة").fill("٣١٫٥٣٩١، ٣٥٫٠٤٩٢");
  await button(map, "تأكيد الموقع").click();
  await expect(add.getByRole("combobox", { name: "البلدة أو الحي" })).toHaveCount(0);
  await expect(add.getByText("تفوح", { exact: true })).toBeVisible();
  await check(add);
  await button(add, "حفظ الموقع").click();
  await expect(from).toHaveAccessibleName("الاستلام من البيت · تفوح");
  await button(page, "تعديل البيت").click();
  const edit = dialog(page, "تعديل الموقع");
  await check(edit);
  await button(edit, "المستودع").click();
  await button(edit, "إغلاق").click();
  await expect(from).toHaveAccessibleName("الاستلام من البيت · تفوح");
  await chooseLanguage(page, "en");
  await expect(chosen(page)).toHaveAccessibleName("Pick up from Home · Taffuh");
});
