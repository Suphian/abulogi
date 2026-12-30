import { expect, test, type Page } from "@playwright/test";
import { brokenNumbers, button, createOrder, field, goToStep, openPhoneMenu, start, switchPerson } from "./helpers";

const choice = (page: Page, name: string) => page.getByRole("combobox", { name, exact: true });
const fragile = (page: Page) => page.getByRole("switch", { name: "Fragile" });
const saved = (page: Page) => page.getByRole("main").getByText("Changes saved", { exact: true });
const drafts = (page: Page) => page.evaluate(() =>
  Object.keys(sessionStorage).filter(key => key.startsWith("abulogi.draft.")));

async function openSettings(page: Page) {
  if (await page.evaluate(() => matchMedia("(width < 64rem)").matches)) {
    const menu = await openPhoneMenu(page);
    await menu.getByRole("link", { name: "Shop settings" }).click();
  } else {
    await button(page, "Settings").click();
    await page.getByRole("menuitem", { name: "Shop settings" }).click();
  }
  await expect(page).toHaveURL("/shop/settings");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Shop settings");
  await expect(choice(page, "Town or neighborhood")).toHaveCount(0);
}

test("merchant push notifications are optional and persist on this device", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "Notification", { value: {
      get permission() { return sessionStorage.getItem("test-permission") ?? "default"; },
      async requestPermission() { sessionStorage.setItem("test-permission", "granted"); return "granted"; },
    } });
  });
  await start(page, "Sameer");
  await openSettings(page);
  const alerts = page.getByRole("switch", { name: "Push notifications" });
  await expect(alerts).not.toBeChecked();
  await alerts.click();
  await expect(alerts).toBeChecked();
  await page.reload();
  await expect(alerts).toBeChecked();
  await alerts.click();
  await page.reload();
  await expect(alerts).not.toBeChecked();
});

test("merchant push notifications explain blocked permission", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "Notification", { value: { permission: "denied" } });
  });
  await start(page, "Sameer");
  await openSettings(page);
  await expect(page.getByRole("switch", { name: "Push notifications" })).toBeDisabled();
  await expect(page.getByText(/Allow notifications in your browser/)).toBeVisible();
});

async function save(page: Page) {
  await button(page, "Save changes").click();
  await expect(saved(page)).toBeVisible();
}

// New numbers are only saved after the code.
async function saveNumbers(page: Page) {
  await button(page, "Save changes").click();
  const dialog = page.getByRole("dialog", { name: "Pretend code" });
  await field(dialog, "6-digit code").fill(await dialog.getByText(/^\d{6}$/).innerText());
  await expect(saved(page)).toBeHidden();
  await button(dialog, "Verify and save").click();
  await expect(saved(page)).toBeVisible();
}

async function pickCarOrVan(page: Page) {
  await button(page, "Vehicle Any").click();
  const dialog = page.getByRole("dialog", { name: "Vehicle" });
  await dialog.getByRole("checkbox", { name: "Car", exact: true }).check();
  await dialog.getByRole("checkbox", { name: "Van" }).check();
  await button(dialog, "Done").click();
}

const appDefaults = { size: "small", vehicle: "Any", fragile: false, payment: "Payment on delivery" };

async function expectForm(page: Page, start: typeof appDefaults) {
  await expect(choice(page, "Town or neighborhood")).toHaveValue("");
  await expect(button(page.getByRole("group", { name: "Deliver to" }), "Pin this location")).toBeVisible();
  await goToStep(page, "Parcel");
  await expect(choice(page, "Size")).toHaveValue(start.size);
  await expect(button(page, "Vehicle " + start.vehicle)).toBeVisible();
  await expect(fragile(page)).toBeChecked({ checked: start.fragile });
  await goToStep(page, "Payment");
  await expect(page.getByRole("radio", { name: start.payment })).toBeChecked();
}

test("a new parcel starts with the shop’s usual choices and an empty destination", async ({ page }) => {
  await start(page, "Sameer");
  await page.goto("/shop/new");
  await expectForm(page, appDefaults);

  await openSettings(page);
  await choice(page, "Size").selectOption({ label: "Medium" });
  await pickCarOrVan(page);
  await fragile(page).check();
  await save(page);
  await page.reload();
  await expect(choice(page, "Size")).toHaveValue("medium");
  await expect(button(page, "Vehicle Car or van")).toBeVisible();
  await expect(fragile(page)).toBeChecked();

  const usual = { ...appDefaults, size: "medium", vehicle: "Car or van", fragile: true };
  await page.goto("/shop/new");
  for (const name of ["Buyer name", "Buyer phone"]) {
    await expect(field(page, name)).toHaveValue("");
    // A field without its own answer follows its form, so the shop's own details are never offered here.
    expect(await field(page, name).evaluate((input: HTMLInputElement) =>
      input.autocomplete || input.form?.autocomplete)).toBe("off");
  }
  await expectForm(page, usual);
  expect(await drafts(page)).toEqual([]);

  // Pinning this buyer's address leaves the next parcel's destination empty.
  await createOrder(page);
  const facts = page.getByRole("main").getByRole("definition");
  await expect(facts.filter({ hasText: /^Medium$/ })).toBeVisible();
  await expect(facts.filter({ hasText: /^Hebron$/ })).toBeVisible();
  await expect(page.getByRole("main")).toContainText("Car or van");
  await page.goto("/shop/new");
  await expectForm(page, usual);

  await switchPerson(page, "Omar");
  await page.goto("/shop/new");
  await expectForm(page, appDefaults);
  await openSettings(page);
  await expect(field(page, "Contact name")).toHaveValue("Omar");
  await choice(page, "Size").selectOption({ label: "Large" });
  await save(page);
  await switchPerson(page, "Sameer");
  await page.goto("/shop/new");
  await expectForm(page, usual);

  // Nobody typed in that form, so it is not an unfinished parcel and the new settings win.
  await openSettings(page);
  await fragile(page).uncheck();
  await save(page);
  await page.goto("/shop/new");
  await expectForm(page, { ...usual, fragile: false });

  // The last address is applied only when the merchant asks for it.
  await goToStep(page, "Route");
  const destination = page.getByRole("group", { name: "Deliver to" });
  await field(page, "Buyer phone").fill("0569000101");
  await expect(button(destination, "Pin this location")).toBeVisible();
  await button(page, "Use this address").click();
  await expect(destination.getByRole("status")).toContainText("Hebron");
  await expect(destination.getByText("Across from the bakery")).toBeVisible();
  await expect(page.getByRole("textbox", { name: /^Landmark/ })).toHaveCount(0);
});

test("a saved draft and an existing parcel never take the usual choices", async ({ page }) => {
  await start(page, "Sameer");
  const edit = "/shop/shipments/ABU-1031/edit";
  const main = page.getByRole("main");
  const values = () => main.locator("input, select, button[aria-haspopup=dialog]").evaluateAll(items => items.map(item =>
    item instanceof HTMLButtonElement ? item.innerText : /^(radio|checkbox)$/.test((item as HTMLInputElement).type) ?
      (item as HTMLInputElement).checked : (item as HTMLInputElement).value));
  await page.goto(edit);
  await expect(field(page, "Buyer name")).toHaveValue("Kareem");
  const before = await values();

  // An earlier version kept a half-typed parcel in this shape.
  await page.evaluate(() => sessionStorage.setItem("abulogi.draft.shop-shoes.u-shop-shoes.new", JSON.stringify({
    fields: {
      name: "Test Buyer", phone: "", areaId: "", locality: "", landmark: "", mapPin: "",
      contents: "", size: "small", invoiceNumber: "", payment: "on_delivery",
      itemAgorot: "", feeAgorot: "", prepaidAgorot: "",
    },
    submitKey: "1-2-3-4",
  })));
  await openSettings(page);
  await choice(page, "Size").selectOption({ label: "Medium" });
  await pickCarOrVan(page);
  await fragile(page).check();
  await page.getByRole("radio", { name: "Already paid" }).check();
  await save(page);
  await page.goto("/shop/new");
  await expect(field(page, "Buyer name")).toHaveValue("Test Buyer");
  await expectForm(page, appDefaults);

  // Picking today's own default is a choice too.
  await page.evaluate(() => sessionStorage.removeItem("abulogi.draft.shop-shoes.u-shop-shoes.new"));
  await page.goto("/shop/new");
  await goToStep(page, "Parcel");
  await expect(choice(page, "Size")).toHaveValue("medium");
  await choice(page, "Size").selectOption({ label: "Small · up to 35 cm" });
  await openSettings(page);
  await expect(choice(page, "Size")).toHaveValue("medium");
  await page.goto("/shop/new");
  await expectForm(page, { ...appDefaults, vehicle: "Car or van", fragile: true, payment: "Already paid" });

  await page.goto(edit);
  await expect(field(page, "Buyer name")).toHaveValue("Kareem");
  expect(await values()).toEqual(before);
});

test("a new phone number needs a code, and the office sees who changed it", async ({ page }) => {
  await start(page, "Sameer");
  await openSettings(page);
  const phone = field(page, "Phone");
  await expect(field(page, "Contact name")).toHaveAttribute("autocomplete", "name");
  await expect(phone).toHaveAttribute("autocomplete", "tel");

  await phone.fill("123");
  await button(page, "Save changes").click();
  await expect(phone).toBeFocused();
  await expect(phone).toHaveAccessibleDescription("Enter a valid mobile number.");

  await phone.fill("0569000123");
  const dialog = page.getByRole("dialog", { name: "Pretend code" });
  // A save that would be refused anyway never asks for a code first.
  await field(page, "Contact name").fill("");
  await button(page, "Save changes").click();
  await expect(field(page, "Contact name")).toBeFocused();
  await expect(dialog).toBeHidden();
  await field(page, "Contact name").fill("Sameer");
  await button(page, "Save changes").click();
  const code = await dialog.getByText(/^\d{6}$/).innerText();
  await field(dialog, "6-digit code").fill(code === "000000" ? "111111" : "000000");
  await button(dialog, "Verify and save").click();
  await expect(dialog).toContainText("Enter the six digits shown above.");
  await expect(saved(page)).toBeHidden();
  await field(dialog, "6-digit code").fill(code);
  await button(dialog, "Verify and save").click();
  await expect(dialog).toBeHidden();
  await expect(saved(page)).toBeVisible();
  await page.reload();
  await expect(phone).toHaveValue("56 900 0123");

  await switchPerson(page, "Rami");
  await page.goto("/office/history");
  await button(page, /^Sameer \(Merchant\) updated the settings of shop Khutwa Shoes/).click();
  await expect(page.getByText("Phone +970 59 900 0001", { exact: true })).toBeVisible();
  await expect(page.getByText("Phone +970 56 900 0123", { exact: true })).toBeVisible();
});

test("WhatsApp can be another number, and staff reach the shop on it", async ({ page }) => {
  await start(page, "Sameer");
  await openSettings(page);
  const main = page.getByRole("main");
  const whatsapp = field(page, "WhatsApp");
  await button(page, "Different WhatsApp").click();
  await whatsapp.fill("0591234");
  await button(page, "Save changes").click();
  await expect(whatsapp).toBeFocused();
  await expect(whatsapp).toHaveAccessibleDescription("Enter a valid mobile number.");

  // The phone's own number is not another one, so there is nothing to confirm.
  await whatsapp.fill("0599 000 001");
  await save(page);
  await whatsapp.fill("00962 79 000 0088");
  await field(page, "Contact name").fill("Sameer from the shoe shop");
  await saveNumbers(page);
  await page.reload();
  await expect(field(page, "Phone")).toHaveValue("59 900 0001");
  await expect(whatsapp).toHaveValue("79 000 0088");
  await choice(page, "Size").selectOption({ label: "Large" });
  await save(page);

  await switchPerson(page, "Rami");
  if (page.viewportSize()!.width < 600) await page.setViewportSize({ width: 360, height: 780 });
  await page.goto("/office/shops");
  await expect(main.getByText("Sameer from the shoe shop").first()).toBeVisible();
  // The longer name gives way, never the number.
  expect(await brokenNumbers(page)).toEqual([]);
  await page.goto("/office/shops/shop-shoes");
  await expect(main.getByRole("link", { name: "+970 59 900 0001" })).toHaveAttribute("href", "tel:0599000001");
  await expect(main.getByRole("link", { name: "WhatsApp +962 79 000 0088" })).toHaveAttribute("href", "https://wa.me/962790000088");
  expect(await brokenNumbers(page)).toEqual([]);

  await switchPerson(page, "Sameer");
  await openSettings(page);
  await whatsapp.fill("");
  await saveNumbers(page);
  await page.reload();
  await expect(button(page, "Different WhatsApp")).toBeVisible();
});

test("the look can be changed on the settings page too", async ({ page }) => {
  await start(page, "Sameer");
  await openSettings(page);
  const look = page.getByRole("group", { name: "Appearance" });
  await expect(button(look, "Same as device")).toHaveAttribute("aria-pressed", "true");
  await button(look, "Dark").click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.reload();
  await expect(button(look, "Dark")).toHaveAttribute("aria-pressed", "true");
});
