import { expect, test, type Page } from "@playwright/test";
import { button, chooseLanguage, offlineTiles, openPhoneMenu, start, switchPerson, unfold } from "./helpers";

const item = /\/shop\/shipments\/ABU-\d+$/;

// The arrow beside the page title, whatever it is called.
const arrow = (page: Page) => page.locator(".ui-work-title > a:first-child");
// On phones, the arrow at the top of a panel that fills the screen.
const panelArrow = (page: Page) => page.locator("dialog.ui-side .ui-icon-button").first();
// Phones hide the parcel's ID in a row, so its link is not named after it.
const row = (page: Page, id: string) => page.locator(".ui-line").filter({ hasText: id }).getByRole("link");
const link = (page: Page, name: string) => page.getByRole("link", { name, exact: true });
const isPhone = (page: Page) => page.viewportSize()!.width < 1024;

async function smallPhone(page: Page) {
  if (isPhone(page)) await page.setViewportSize({ width: 360, height: 740 });
}

async function find(page: Page, text: string) {
  const search = page.getByRole("dialog").getByRole("combobox");
  // The shortcut does nothing until the page has loaded.
  await expect(async () => {
    await page.keyboard.press("Control+k");
    await expect(search).toBeVisible({ timeout: 1000 });
  }).toPass();
  await search.fill(text);
  await page.getByRole("option", { name: text }).first().click();
}

async function openAttention(page: Page) {
  await page.getByRole("main").locator(".ui-summary-item").first().click();
  await expect(page).toHaveURL(item);
}

async function openPayouts(page: Page) {
  if (isPhone(page)) await openPhoneMenu(page);
  await link(page, "Payouts").click();
  await expect(page).toHaveURL("/shop/payouts");
}

test("overview, item, arrow: back to the overview, and Back does not reopen the item", async ({ page }) => {
  await smallPhone(page);
  await start(page, "Sameer");
  await openPayouts(page);
  await link(page, "Overview").click();
  await openAttention(page);
  await arrow(page).click();
  await expect(page).toHaveURL("/shop");
  await page.goBack();
  await expect(page).toHaveURL("/shop/payouts");
});

test("the arrow says where it goes, in both languages, and survives a refresh", async ({ page }) => {
  await smallPhone(page);
  await start(page, "Sameer", "ar");
  await openAttention(page);
  await expect(arrow(page)).toHaveAccessibleName("العودة إلى «نظرة عامة»");
  await chooseLanguage(page, "en");
  await expect(arrow(page)).toHaveAccessibleName("Back to Overview");
  await page.reload();
  await expect(arrow(page)).toHaveAccessibleName("Back to Overview");
  const box = (await arrow(page).boundingBox())!;
  if (isPhone(page)) expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
  await arrow(page).click();
  await expect(page).toHaveURL("/shop");
  await expect(page.locator(".ui-summary-item").first()).toBeVisible();
});

test("the arrow works from the keyboard after skipping to the content", async ({ page }) => {
  await start(page, "Sameer");
  await openAttention(page);
  await link(page, "Skip to content").focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();
  await arrow(page).focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL("/shop");
});

test("the list comes back with its filter and search", async ({ page }) => {
  await smallPhone(page);
  await start(page, "Sameer");
  await link(page, "Shipments").click();
  const filter = button(page, /^Filter shipments/);
  if (isPhone(page)) {
    await filter.click();
    await page.getByRole("menuitemcheckbox", { name: "Waiting" }).click();
  } else await button(page, "Waiting").click();
  await expect(page).toHaveURL(/filter=waiting/);
  const search = page.getByRole("searchbox", { name: "Search shipments" });
  await search.fill("ABU-1031");
  await expect(page).toHaveURL(/q=ABU-1031/);
  const list = page.url();
  await row(page, "ABU-1031").click();
  await expect(page).toHaveURL(/\/shop\/shipments\/ABU-1031/);
  await expect(arrow(page)).toHaveAccessibleName("Back to Shipments");
  await arrow(page).click();
  await expect(page).toHaveURL(list);
  await expect(search).toHaveValue("ABU-1031");
  if (isPhone(page)) await expect(filter).toHaveText("Waiting");
  else await expect(button(page, "Waiting")).toHaveAttribute("aria-pressed", "true");
  await page.goBack();
  await expect(page).toHaveURL("/shop/shipments");
});

test("the list comes back where it was scrolled", async ({ page }) => {
  await page.setViewportSize({ width: isPhone(page) ? 360 : 1440, height: 480 });
  await start(page, "Sameer");
  await page.goto("/shop/shipments");
  await expect(row(page, "ABU-1031")).toBeVisible();
  // Phones scroll the page. Laptops scroll the list inside it.
  const place = () => page.evaluate(() =>
    Math.round(window.scrollY + document.querySelector(".ui-work-scroll")!.scrollTop));
  await page.evaluate(() => {
    window.scrollTo(0, 150);
    document.querySelector(".ui-work-scroll")!.scrollTop = 150;
  });
  await expect.poll(place).toBe(150);
  await row(page, "ABU-1031").evaluate(element => (element as HTMLElement).click());
  await expect(page).toHaveURL("/shop/shipments/ABU-1031");
  await page.reload();
  await arrow(page).click();
  await expect(page).toHaveURL("/shop/shipments");
  await expect.poll(place).toBe(150);
});

test("a page opened on its own goes up to its list, not out of the app", async ({ page }) => {
  await smallPhone(page);
  await start(page, "Sameer");
  for (const [path, name, parent] of [
    ["/shop/shipments/ABU-1018", "Back to Shipments", "/shop/shipments"],
    ["/shop/shipments/ABU-1020?filter=moving&q=ABU-1020", "Back to Shipments", "/shop/shipments?filter=moving&q=ABU-1020"],
    ["/shop/new/import", "Back to New parcel", "/shop/new"],
    ["/shop/shipments/ABU-1031/label", "Back to Shipment details", "/shop/shipments/ABU-1031"],
  ]) {
    await page.goto("/shop");
    await page.goto(path);
    await expect(arrow(page)).toHaveAccessibleName(name);
    await arrow(page).click();
    await expect(page).toHaveURL(parent);
    await page.goBack();
    await expect(page).toHaveURL("/shop");
  }
});

test("New parcel, Import orders, arrow: back to the form, then to the page before it", async ({ page }) => {
  await smallPhone(page);
  await start(page, "Sameer");
  await expect(page).toHaveURL("/shop");
  await link(page, "New parcel").click();
  await expect(page).toHaveURL("/shop/new");
  await link(page, "Import orders").click();
  await expect(page).toHaveURL("/shop/new/import");
  await expect(arrow(page)).toHaveAccessibleName("Back to New parcel");
  await arrow(page).click();
  await expect(page).toHaveURL("/shop/new");
  await expect(arrow(page)).toHaveAccessibleName("Back to Overview");
  await page.goBack();
  await expect(page).toHaveURL("/shop");
});

test("a saved form is not a place to go back to", async ({ page }) => {
  await smallPhone(page);
  await start(page, "Sameer");
  await openPayouts(page);
  await find(page, "ABU-1031");
  await expect(page).toHaveURL("/shop/shipments/ABU-1031");
  await expect(arrow(page)).toHaveAccessibleName("Back to Payouts");
  if (isPhone(page)) {
    await button(page, "Parcel actions").click();
    await page.getByRole("menuitem", { name: "Edit parcel" }).click();
  } else await link(page, "Edit").click();
  await expect(arrow(page)).toHaveAccessibleName("Back to Shipment details");
  await button(page, "Save changes").click();
  await expect(page).toHaveURL("/shop/shipments/ABU-1031");
  await expect(arrow(page)).toHaveAccessibleName("Back to Payouts");
  await arrow(page).click();
  await expect(page).toHaveURL("/shop/payouts");
});

test("the arrow never offers another person's pages", async ({ page }) => {
  await smallPhone(page);
  await start(page, "Sameer");
  await openAttention(page);
  const first = page.url();
  await link(page, "Shipments").click();
  await expect(page).toHaveURL("/shop/shipments");
  await switchPerson(page, "Omar");
  await find(page, "ABU-1023");
  await expect(page).toHaveURL("/shop/shipments/ABU-1023");
  await expect(arrow(page)).toHaveAccessibleName("Back to Overview");
  // Back still walks through the first person's pages. The arrow must not.
  await page.goBack();
  await expect(page).toHaveURL("/shop");
  await page.goBack();
  await expect(page).toHaveURL(first);
  await expect(arrow(page)).toHaveAccessibleName("Back to Shipments");
  await arrow(page).click();
  await expect(page).toHaveURL("/shop/shipments");
});

test("every area returns to where the person came from", async ({ page }) => {
  test.setTimeout(90_000);
  await offlineTiles(page);
  await start(page, "Hala");
  await page.goto("/dispatch/exceptions");
  await find(page, "ABU-1020");
  await expect(arrow(page)).toHaveAccessibleName("Back to Problems");
  await page.getByRole("main").locator('a[href^="/office/shops/"]').first().click();
  await expect(page).toHaveURL(/\/office\/shops\//);
  await expect(arrow(page)).toHaveAccessibleName("Back to Parcel details");
  await arrow(page).click();
  await expect(page).toHaveURL("/dispatch/parcels/ABU-1020");
  await arrow(page).click();
  await expect(page).toHaveURL("/dispatch/exceptions");

  await switchPerson(page, "Karam");
  await page.goto("/driver/shift");
  await find(page, "ABU-1020");
  await expect(page).toHaveURL("/driver/stops/ABU-1020");
  await expect(arrow(page)).toHaveAccessibleName("Back to End shift");
  await arrow(page).click();
  await expect(page).toHaveURL("/driver/shift");
});

test("Back to week does not leave the day behind it", async ({ page }) => {
  await start(page, "Hala");
  await button(page, "Week").click();
  await page.getByRole("list", { name: "Week" }).getByRole("listitem").first().getByRole("button").first().click();
  await expect(page).toHaveURL(/day=/);
  await button(page, "Back to week").click();
  await expect(page).not.toHaveURL(/day=/);
  await page.goBack();
  await expect(page.getByRole("list", { name: "Week" })).toBeVisible();
  await expect(page).not.toHaveURL(/day=/);
});

test("filters and panels on a page do not hold the arrow back", async ({ page }) => {
  await start(page, "Nour");
  await page.goto("/office/reports");
  await page.goto("/office");
  await unfold(page);
  await page.locator('main a[href="/office/money?place=overdue"]').click();
  await expect(page).toHaveURL("/office/money?place=overdue");
  await expect(arrow(page)).toHaveAccessibleName("Back to Office");
  const rows = page.getByRole("main").locator(".ui-line button");
  await rows.first().click();
  await expect(page).toHaveURL(/shop=/);
  await button(page.locator(".ui-side"), "Back").click();
  await expect(page).toHaveURL("/office/money?place=overdue");
  await arrow(page).click();
  await expect(page).toHaveURL("/office");
});

test("a panel opened from another page goes back there on a phone", async ({ page }) => {
  test.skip(!isPhone(page), "The panel sits beside the list on a laptop.");
  await offlineTiles(page);
  await smallPhone(page);
  await start(page, "Hala");
  await page.goto("/dispatch/parcels/ABU-1020");
  await page.getByRole("main").locator('a[href^="/dispatch?driver="]').first().click();
  await expect(page).toHaveURL(/\/dispatch\?driver=/);
  await expect(panelArrow(page)).toHaveAccessibleName("Back to Parcel details");
  await panelArrow(page).click();
  await expect(page).toHaveURL("/dispatch/parcels/ABU-1020");
});

test("a panel opened from its own list still closes to that list", async ({ page }) => {
  await smallPhone(page);
  await start(page, "Rami");
  await find(page, "Rates");
  await expect(page).toHaveURL("/office/rates");
  await find(page, "History");
  await expect(page).toHaveURL("/office/history");
  await page.getByRole("main").locator(".ui-line button").first().click();
  await button(page.locator(".ui-side"), "Back").click();
  await expect(page).toHaveURL("/office/history");
  await expect(page.locator(".ui-side")).toHaveCount(0);
});
