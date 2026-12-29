import { expect, test, type Page } from "@playwright/test";
import { stateKey } from "../../src/data/storage";
import { assign, blankMap, button, chooseLanguage, field, goToStep, offlineTiles, pinAddress, start, switchPerson, unfold } from "./helpers";

const fee = (page: Page) => page.locator("input[name=feeAgorot]");

const to = (page: Page, name = "Deliver to") => page.getByRole("main").getByRole("group", { name, exact: true });
const town = (page: Page) => to(page).getByRole("combobox", { name: "Town or neighborhood" });
const pinMap = (page: Page, name = "Deliver to") => page.getByRole("dialog", { name, exact: true });
// Without a map, a pasted link or the phone's location still has to work.
test.beforeEach(({ page }) => offlineTiles(page));

async function buyer(page: Page) {
  await field(page, "Buyer name").fill("Test Buyer");
  await field(page, "Buyer phone").fill("0569000999");
}

/** Check the live quote before finishing the route. */
async function routeQuote(page: Page) {
  await goToStep(page, "Payment");
  const amount = await fee(page).inputValue();
  await goToStep(page, "Route");
  return amount;
}

/** Drags the map, so the pin ends up that many pixels away from where it was. */
async function moveMap(page: Page, right: number, up: number) {
  const box = (await pinMap(page).locator("canvas").boundingBox())!;
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await page.mouse.move(x + right / 2, y - up / 2);
  await page.mouse.down();
  await page.mouse.move(x, y, { steps: 5 });
  await page.mouse.move(x - right / 2, y + up / 2, { steps: 5 });
  // Without this pause the map keeps gliding after the hand lets go.
  await page.waitForTimeout(200);
  await page.mouse.up();
}

test("the delivery pin sets the suggested price and weight sets vehicle limits", async ({ page }) => {
  await start(page, "Sameer");
  await page.goto("/shop/new");
  await buyer(page);
  await expect(page.getByRole("combobox", { name: "Area" })).toHaveCount(0);
  await expect(page.getByText("What's inside")).toHaveCount(0);
  await expect(town(page)).toHaveValue("");
  await expect(page.locator("input[name=landmark]")).toHaveCount(0);
  await expect(fee(page)).toBeHidden();
  await pinAddress(page, "31.7001, 35.2161");
  await expect(to(page)).toContainText("Beit Sahour");
  await expect(town(page)).toHaveCount(0);
  await expect(page.locator("input[name=landmark]")).toHaveCount(0);
  const base = Number(await routeQuote(page));
  expect(base).toBeGreaterThanOrEqual(25);
  await button(page, "Continue").click();
  await field(page, "Weight").fill("7");
  await expect(button(page, "Vehicle Any")).toBeVisible();
  await field(page, "Weight").fill("7.5");
  await expect(button(page, "Vehicle Car, taxi or van")).toBeVisible();
  await button(page, "Continue").click();
  const delivery = Number(await fee(page).inputValue());
  expect(delivery).toBeGreaterThan(base);
  await field(page, "Item price").fill("150");

  await goToStep(page, "Parcel");
  await field(page, "Weight").fill("31");
  await button(page, "Continue").click();
  await expect(field(page, "Weight")).toBeFocused();
  await expect(field(page, "Weight")).toHaveAccessibleDescription(/We carry boxes up to 30 kg\./);
  await field(page, "Weight").fill("7.5");
  await button(page, "Continue").click();
  await expect(field(page, "Item price")).toHaveValue("150");
  await button(page, "Create parcel").click();
  await expect(page).toHaveURL(/\/shop\/shipments\/ABU-\d+$/);
  await expect(page.getByText("Small · 7.5 kg", { exact: true })).toBeVisible();
  await unfold(page);
  await expect(page.getByText("Bethlehem · Beit Sahour", { exact: true })).toBeVisible();
  await expect(page.getByText("Delivery fee to driver", { exact: true }).locator("+ dd")).toHaveText("-₪" + delivery);
});

test("a general destination gets a quote until a more precise pin replaces it", async ({ page }) => {
  await start(page, "Sameer");
  await page.goto("/shop/new");
  await town(page).selectOption({ label: "Hebron" });
  await expect(town(page)).toHaveValue("Hebron");
  const localFee = Number(await routeQuote(page));
  expect(localFee).toBeGreaterThanOrEqual(20);
  await page.reload();
  await expect(town(page)).toHaveValue("Hebron");
  await pinAddress(page, "31.7001, 35.2161");
  await expect(town(page)).toHaveCount(0);
  await expect(to(page)).toContainText("Beit Sahour");
  expect(Number(await routeQuote(page))).toBeGreaterThan(localFee);
});

test("the merchant pins a door somewhere else on the map, and the town and price follow", async ({ page }) => {
  await blankMap(page);
  await start(page, "Sameer");
  await page.goto("/shop/new");
  await buyer(page);
  const first = (await button(to(page), "Pin this location").boundingBox())!;
  await expect(town(page)).toBeVisible();
  if (page.viewportSize()!.width < 1024) expect(first.height).toBeGreaterThanOrEqual(44);
  await button(to(page), "Pin this location").click();
  const confirm = button(pinMap(page), "Confirm location");
  await expect(pinMap(page).locator('[aria-busy="false"] canvas')).toBeVisible();
  // Nobody has to share where they are.
  await button(pinMap(page), "Use my location").click();
  await expect(pinMap(page).getByText("Can’t get your location. Move the map to the right spot.")).toBeVisible();
  await expect(confirm).toBeDisabled();
  // From the shop in Hebron to Halhul, five kilometers north.
  await button(pinMap(page), "Zoom out").click();
  await page.waitForTimeout(400);
  await button(pinMap(page), "Zoom out").click();
  await page.waitForTimeout(400);
  await moveMap(page, 0, 150);
  await moveMap(page, 0, 150);
  await confirm.click();
  await expect(pinMap(page)).toHaveCount(0);
  await expect(to(page).getByRole("status")).toContainText("Pinned");
  await expect(button(to(page), "Change")).toBeFocused();
  await expect(to(page)).toContainText("Halhul");
  expect(Number(await routeQuote(page))).toBeGreaterThanOrEqual(23);

  await button(to(page), "Remove pin").click();
  await expect(town(page)).toHaveValue("");
  expect(await routeQuote(page)).toBe("");
  // Reopening the map starts at the door just pinned, even when far from the pickup.
  await pinAddress(page, "31.7001, 35.2161");
  await button(to(page), "Change").click();
  await expect(pinMap(page).locator('[aria-busy="false"] canvas')).toBeVisible();
  await moveMap(page, 60, 60);
  await confirm.click();
  await expect(to(page)).toContainText("Beit Sahour");

  await button(page, "Continue").click();
  await field(page, "Weight").fill("0.9");
  await button(page, "Continue").click();
  await field(page, "Item price").fill("150");
  await button(page, "Create parcel").click();
  await expect(page).toHaveURL(/\/shop\/shipments\/ABU-\d+$/);
  await unfold(page);
  await expect(page.getByText("Bethlehem · Beit Sahour", { exact: true })).toBeVisible();
});

test("choosing a saved customer never moves the pin the merchant just set", async ({ page }) => {
  await start(page, "Sameer");
  await page.goto("/shop/new");
  await pinAddress(page, "31.7001, 35.2161");
  await expect(to(page)).toContainText("Beit Sahour");
  const quoted = await routeQuote(page);
  expect(Number(quoted)).toBeGreaterThanOrEqual(25);
  // The pin is still the merchant's own after a break.
  await page.reload();
  await field(page, "Buyer phone").fill("0569000131");
  await page.getByRole("option", { name: /Kareem/ }).click();
  await expect(field(page, "Buyer name")).toHaveValue("Kareem");
  await expect(to(page).getByRole("status")).toContainText("Pinned");
  await expect(to(page)).toContainText("Beit Sahour");
  await expect(to(page)).not.toContainText("Above the pharmacy");
  expect(await routeQuote(page)).toBe(quoted);
  // Also after choosing the wrong person first.
  await field(page, "Buyer name").fill("Aya");
  await page.getByRole("option", { name: /0122/ }).click();
  await expect(field(page, "Buyer name")).toHaveValue("Aya");
  await expect(to(page)).toContainText("Beit Sahour");
  // Without a pin of its own, the parcel goes to the address of whoever is chosen.
  await button(to(page), "Remove pin").click();
  await field(page, "Buyer name").fill("Kareem");
  await page.getByRole("option", { name: /0131/ }).click();
  await expect(to(page).getByRole("status")).toContainText("Pinned");
  await expect(to(page).getByText("Above the pharmacy", { exact: true })).toBeVisible();
  await expect(page.locator("input[name=landmark]")).toHaveCount(0);
});

test("a merchant standing at the door uses the phone's own location", async ({ page, context }) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: 31.5075, longitude: 35.0272 });
  await start(page, "Sameer");
  await page.goto("/shop/new");
  await button(to(page), "Pin this location").click();
  await button(pinMap(page), "Use my location").click();
  await button(pinMap(page), "Confirm location").click();
  await expect(to(page)).toContainText("Dura");
  expect(Number(await routeQuote(page))).toBeGreaterThanOrEqual(22);
});

test("a pin outside our towns or in a paused area never gets another town's price", async ({ page }) => {
  await start(page, "Sameer");
  await page.goto("/shop/new");
  await buyer(page);
  await pinAddress(page, "31.539, 35.049");
  await expect(to(page)).toContainText("Taffuh");
  expect(Number(await routeQuote(page))).toBeGreaterThanOrEqual(20);

  await pinAddress(page, "31.903, 35.204");
  await expect(to(page)).not.toContainText("Taffuh");
  expect(await routeQuote(page)).toBe("");
  await expect(to(page)).toHaveAccessibleDescription("Outside the delivery area. Move the pin.");
  await button(page, "Continue").click();
  await expect(button(to(page), "Change")).toBeFocused();
  await expect(page).toHaveURL("/shop/new");

  await pinAddress(page, "31.397, 35.066");
  await expect(to(page)).toContainText("As-Samu");
  expect(await routeQuote(page)).toBe("");
  await expect(to(page)).toHaveAccessibleDescription(/Delivery is unavailable in this area/);
  await button(page, "Continue").click();
  await expect(button(to(page), "Change")).toBeFocused();
  await expect(page).toHaveURL("/shop/new");

  // Removing a pin also clears the detected locality.
  await button(to(page), "Remove pin").click();
  await expect(button(to(page), "Pin this location")).toBeFocused();
  await expect(town(page)).toHaveValue("");
  await button(page, "Continue").click();
  await expect(button(to(page), "Pin this location")).toBeFocused();
  await expect(to(page)).toHaveAccessibleDescription("Choose a town or pin the delivery location.");
  await expect(page).toHaveURL("/shop/new");
});

test("a pin replaces the landmark on every screen and on paper", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-27T08:00:00Z"));
  await start(page, "Sameer");
  await page.goto("/shop/new");
  await buyer(page);
  // Jumping ahead cannot skip the route check. Creation brings the missing field back into view.
  await goToStep(page, "Parcel");
  await field(page, "Weight").fill("0.9");
  await goToStep(page, "Payment");
  await field(page, "Item price").fill("150");
  await button(page, "Create parcel").click();
  await expect(button(to(page), "Pin this location")).toBeFocused();
  await expect(to(page)).toHaveAccessibleDescription("Choose a town or pin the delivery location.");
  await pinAddress(page, "https://www.google.com/maps/place/Taffuh/@31.53,35.04,15z/data=!3m1!4b1!4m6!3m5!1s0!8m2!3d31.5391!4d35.0492");
  await goToStep(page, "Payment");
  await button(page, "Create parcel").click();
  await expect(page).toHaveURL(/\/shop\/shipments\/ABU-\d+$/);
  const id = new URL(page.url()).pathname.split("/").pop()!;
  await unfold(page);
  await expect(page.getByText("Landmark", { exact: true })).toHaveCount(0);

  await switchPerson(page, "Hala");
  await page.goto("/dispatch/parcels/" + id);
  await expect(page.getByText("Taffuh", { exact: true })).toBeVisible();
  const link = page.getByRole("link", { name: "Open buyer page" });
  await expect(link).toHaveAttribute("href", /^\/b\/.+/);
  const buyerPage = (await link.getAttribute("href"))!;
  await assign(page, "Karam");
  // The driver's printed list has no map to tap.
  await page.goto("/dispatch/manifest/u-driver-1");
  await expect(page.getByRole("main")).toContainText("31.53910, 35.04920");

  await page.goto(buyerPage);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Pickup confirmed");
  await expect(page.getByRole("definition").filter({ hasText: /^Khutwa Shoes$/ })).toBeVisible();
  await expect(page.getByText("Small · 0.9 kg", { exact: true })).toBeVisible();
  await expect(page.getByRole("definition").filter({ hasText: /^Taffuh$/ })).toBeVisible();
});

test("drafts and parcels saved before this change keep their own town", async ({ page }) => {
  await start(page, "Sameer");
  await page.goto("/shop/new");
  await expect(field(page, "Buyer name")).toBeVisible();
  await page.evaluate(key => {
    sessionStorage.setItem("abulogi.draft.shop-shoes.u-shop-shoes.new", JSON.stringify({ submitKey: "old-draft", fields: {
      name: "Test Buyer", phone: "0569000999", areaId: "dura", locality: "Beit Awwa", landmark: "Sample shop", mapPin: "https://maps",
      contents: "Running shoes", size: "small", invoiceNumber: "TEST-OLD", payment: "on_delivery", amountDueAgorot: "150",
    } }));
    // As saved before this change: no weight. Staff have since removed the town.
    const state = JSON.parse(localStorage.getItem(key)!);
    const older = state.parcels.find((p: { id: string }) => p.id === "ABU-1031");
    delete older.weightGrams;
    older.contents = "Running shoes";
    const hebron = state.areas.find((a: { id: string }) => a.id === "hebron");
    hebron.localities = hebron.localities.filter((town: { en: string }) => town.en !== "Ras al-Jura");
    localStorage.setItem(key, JSON.stringify(state));
  }, stateKey);
  await page.reload();
  await expect(field(page, "Buyer name")).toHaveValue("Test Buyer");
  await expect(town(page)).toHaveValue("Beit Awwa");
  await expect(to(page).getByText("Sample shop", { exact: true })).toBeVisible();
  await expect(page.locator("input[name=landmark]")).toHaveCount(0);
  await expect(button(to(page), "Pin this location")).toBeVisible();
  await goToStep(page, "Payment");
  await expect(field(page, "Item price")).toHaveValue("");
  await expect(field(page, "Item price")).toHaveAccessibleDescription(/Previous total ₪150/);
  await button(page, "Create parcel").click();
  await expect(field(page, "Weight")).toHaveValue("");
  await expect(field(page, "Weight")).toBeFocused();
  await field(page, "Weight").fill("8");
  await button(page, "Continue").click();
  await button(page, "Create parcel").click();
  await expect(field(page, "Item price")).toBeFocused();
  expect(Number(await fee(page).inputValue())).toBeGreaterThan(22);

  await page.goto("/shop/shipments/ABU-1031");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("ABU-1031");
  await unfold(page);
  await expect(page.getByRole("definition").filter({ hasText: /^Not set$/ })).toBeVisible();
  await expect(page.getByRole("main")).toContainText("Ras al-Jura");
  await expect(page.locator("body")).not.toContainText("Running shoes");
  await page.goto("/shop/shipments/ABU-1031/edit");
  await expect(town(page)).toHaveCount(0);
  await expect(button(to(page), "Change")).toBeVisible();
  await expect(to(page)).toHaveAccessibleDescription(/Delivery is unavailable in this area/);
  await field(page, "Weight").fill("1.2");
  await button(page, "Save changes").click();
  await expect(button(to(page), "Change")).toBeFocused();
  await pinAddress(page, "31.542, 35.093");
  await expect(to(page)).toContainText("Ein Sara");
  await button(page, "Save changes").click();
  await expect(page).toHaveURL("/shop/shipments/ABU-1031");
  await expect(page.getByText("Small · 1.2 kg", { exact: true })).toBeVisible();
});

test("the delivery pin and weight work in Arabic, with Arabic digits", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await start(page, "Omar", "ar");
  await page.goto("/shop/shipments/ABU-1029/edit");
  const destination = to(page, "التوصيل إلى");
  await expect(destination).toContainText("الكرمل");
  await expect(destination).toHaveAccessibleDescription(/التوصيل غير متاح في هذه المنطقة/);
  await expect(page.getByRole("combobox", { name: "البلدة أو الحي" })).toHaveCount(0);
  await page.goto("/shop/new");
  await expect(destination.getByRole("combobox", { name: "البلدة أو الحي" })).toBeVisible();
  async function pinArabic(coordinates: string) {
    await button(destination, /^(تحديد الموقع على الخريطة|تغيير)$/).click();
    const dialog = pinMap(page, "التوصيل إلى");
    await field(dialog, "أو الصق رابط خريطة").fill(coordinates);
    await button(dialog, "تأكيد الموقع").click();
    await expect(dialog).toHaveCount(0);
  }
  await pinArabic("٣١٫٦٢٥، ٣٥٫١٠٤");
  await expect(destination).toContainText("بيت أمر");
  await expect(page.getByRole("combobox", { name: "البلدة أو الحي" })).toHaveCount(0);
  // Each pair should share one row on a narrow phone in either language.
  async function checkPairs(...selectors: string[]) {
    for (const selector of selectors) {
      const positions = await page.locator(selector).evaluateAll(nodes => nodes.map(node => {
        const rect = (node.closest("label") ?? node).getBoundingClientRect();
        return { top: rect.top, height: rect.height };
      }));
      expect(positions).toHaveLength(2);
      expect(positions[0].height, selector).toBeGreaterThan(0);
      expect(positions[0].top, selector).toBeCloseTo(positions[1].top, 0);
      if (test.info().project.name !== "laptop") {
        for (const { height } of positions) expect(height, selector).toBeGreaterThanOrEqual(44);
      }
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  }
  async function checkLayout() {
    await checkPairs("[name=pickupMode][type=radio]");
    await goToStep(page, "Parcel");
    await checkPairs("[name=size], [name=weight]");
    await goToStep(page, "Payment");
    await checkPairs("[name=payment][type=radio]", "[name=itemAgorot], [name=feeAgorot]");
  }
  await checkLayout();
  await goToStep(page, "Parcel");
  await field(page, "الوزن").fill("٢٨٫٨٨٨");
  await expect(field(page, "الوزن")).toHaveValue("28.888");
  await field(page, "الوزن").fill("٧٫٥");
  await expect(field(page, "الوزن")).toHaveValue("7.5");
  await goToStep(page, "Payment");
  expect(Number(await fee(page).inputValue())).toBeGreaterThan(23);
  await goToStep(page, "Route");
  await pinArabic("٣١٫٩٠٣، ٣٥٫٢٠٤");
  await expect(destination).toHaveAccessibleDescription("الموقع خارج منطقة التوصيل. حرّك الدبوس.");
  await expect(destination).not.toContainText("بيت أمر");
  await pinArabic("٣١٫٦٢٥، ٣٥٫١٠٤");
  await expect(destination).toContainText("بيت أمر");
  await chooseLanguage(page, "en");
  await expect(to(page)).toContainText("Beit Ummar");
  await checkLayout();
});

test("ASAP or a scheduled pickup with a valid time in Hebron", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-27T08:00:00Z"));
  await start(page, "Sameer");
  await page.goto("/shop/new");
  const asap = page.getByRole("radio", { name: "ASAP" });
  const schedule = page.getByRole("radio", { name: "Scheduled" });
  const time = page.getByLabel("Pickup time", { exact: true });
  await expect(asap).toBeChecked();
  await expect(time).toHaveCount(0);
  await schedule.check();
  await time.fill("2026-12-26T10:45");
  await buyer(page);
  await pinAddress(page);
  await expect(to(page)).toContainText("Hebron");
  await button(page, "Continue").click();
  await expect(time).toBeFocused();
  await expect(time).toHaveAccessibleDescription(/Choose a pickup time within the next 14 days/);
  await time.fill("2026-12-28T10:45");
  await page.reload();
  await expect(schedule).toBeChecked();
  await expect(time).toHaveValue("2026-12-28T10:45");
  await button(page, "Continue").click();
  await field(page, "Weight").fill("1");
  await button(page, "Continue").click();
  await field(page, "Item price").fill("150");
  await button(page, "Create parcel").click();
  await expect(page).toHaveURL(/\/shop\/shipments\/ABU-\d+$/);
  await expect(page.getByRole("main")).toContainText("10:45");
});
