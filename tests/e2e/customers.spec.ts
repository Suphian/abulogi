import { expect, test, type Page } from "@playwright/test";
import { button, createOrder, field, offlineTiles, start, switchPerson } from "./helpers";

const suggestions = (page: Page, list = "Customers") => page.getByRole("listbox", { name: list }).getByRole("option");
const rows = (page: Page) => page.getByRole("main").locator("summary");

async function find(page: Page, text: string) {
  await page.goto("/shop/customers");
  await page.getByRole("searchbox", { name: "Search customers" }).fill(text);
}

for (const lang of ["en", "ar"] as const) {
  test(lang + " merchant can find a customer, call and open their shipment history", async ({ page }) => {
    const ar = lang === "ar";
    await start(page, "Sameer", lang);
    await page.goto("/shop/customers");
    const main = page.getByRole("main");
    const search = main.getByRole("searchbox");
    await search.fill("ABU-1002"); // Another shop
    await expect(main.locator("summary")).toHaveCount(0);
    await main.getByRole("button", { name: ar ? "مسح الفلاتر" : "Clear filters" }).click();
    await main.getByRole("button", { name: ar ? /^شحنات جارية/ : /^Active/ }).click();
    await search.fill(ar ? "٠٥٦٩٠٠٠١٢٠" : "+970 569 000 120");
    const row = main.locator("summary");
    await expect(row).toHaveCount(1);
    await expect(row).toContainText(ar ? "جمال" : "Jamal");
    await expect(row).toContainText(ar ? "تفوح" : "Taffuh");
    await expect(row.locator("time")).toBeVisible();
    await expect(main.getByRole("link", { name: ar ? /اتصال.*جمال/ : /Call.*Jamal/ }))
      .toHaveAttribute("href", "tel:0569000120");
    await main.getByRole("button", { name: ar ? /^متكررون/ : /^Repeat/ }).click();
    await expect(row).toHaveCount(0);
    await main.getByRole("button", { name: ar ? /^الكل/ : /^All/ }).click();
    await search.fill("INV-220");
    await row.press("Enter");
    const shipment = main.getByRole("link", { name: "ABU-1020" });
    await expect(shipment).toHaveAccessibleDescription(/₪230/);
    await shipment.click();
    await expect(page).toHaveURL("/shop/shipments/ABU-1020");
  });
}

test("someone new is saved, reused, updated and removed", async ({ page }) => {
  test.setTimeout(90000);
  await start(page, "Sameer");
  const first = await createOrder(page);

  // They are in the list with their parcel, and a new one starts with everything filled in.
  await find(page, "test buyer");
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page)).toContainText("+970 56 900 0999");
  await rows(page).click();
  await expect(page.getByRole("link", { name: first })).toBeVisible();
  await page.getByRole("main").getByRole("link", { name: "New parcel" }).click();
  await expect(field(page, "Buyer name")).toHaveValue("Test Buyer");
  await expect(field(page, "Buyer phone")).toHaveValue("56 900 0999");
  await expect(page.getByRole("combobox", { name: "Town or neighborhood" })).toHaveCount(0);
  await expect(page.getByRole("group", { name: "Deliver to" })).toContainText("Hebron");
  await expect(field(page, "Landmark Optional")).toHaveValue("Opposite the sample shop");
  // Their last address is already there, so there is nothing to offer.
  await expect(button(page, "Use this address")).toHaveCount(0);

  // Something different needs one tick to reach the saved customer.
  const update = page.getByRole("checkbox", { name: "Update Test Buyer in Customers" });
  await expect(update).toHaveCount(0);
  await field(page, "Landmark Optional").fill("Behind the school");
  await expect(update).not.toBeChecked();
  await update.check();
  await field(page, "Weight").fill("0.5");
  await field(page, "Item price").fill("90");
  await button(page, "Create parcel").click();
  await expect(page).toHaveURL(/\/shop\/shipments\/ABU-\d+$/);
  const second = new URL(page.url()).pathname.split("/").pop()!;
  expect(second).not.toBe(first);

  await find(page, "٠٥٦٩٠٠٠٩٩٩");
  await rows(page).click();
  await expect(page.getByText("Behind the school")).toBeVisible();
  await expect(page.getByRole("link", { name: /^ABU-/ })).toHaveCount(2);

  await button(page, "Edit").click();
  const dialog = page.getByRole("dialog");
  await field(dialog, "Name").fill("Test Buyer Two");
  await button(dialog, "Different WhatsApp").click();
  await field(dialog, "WhatsApp").fill("0569000998");
  await button(dialog, "Save").click();
  await expect(dialog).toBeHidden();
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page)).toContainText("Test Buyer Two");
  await expect(page.getByRole("main").getByRole("link", { name: "WhatsApp" }))
    .toHaveAttribute("href", "https://wa.me/970569000998");

  await button(page, "Remove").click();
  await button(dialog, "Remove").click();
  await expect(page.getByText("No matches")).toBeVisible();
  await page.goto("/shop/shipments/" + first);
  await expect(page.getByRole("main").getByText("Test Buyer", { exact: true }).first()).toBeVisible();
});

test("a saved address follows the pin, and removing the pin keeps the customer and directions", async ({ page }) => {
  test.setTimeout(60000);
  await offlineTiles(page);
  await start(page, "Sameer");
  await page.goto("/shop/customers");
  await button(page, "Add customer").click();
  const form = page.getByRole("dialog", { name: /^(Add|Edit) customer$/ });
  const row = rows(page).filter({ hasText: "Sample Pin Buyer" });
  await field(form, "Name").fill("Sample Pin Buyer");
  await field(form, "Phone").fill("0569000996");
  await form.getByText("Address", { exact: true }).click();
  await expect(form.getByRole("combobox", { name: "Town" })).toHaveCount(0);
  await field(form, "Landmark").fill("Blue gate");

  async function pin(coordinates: string) {
    await button(form, /^(Pin this location|Change)$/).click();
    const map = page.getByRole("dialog", { name: "Map pin" });
    await field(map, "Or paste a map link").fill(coordinates);
    await button(map, "Confirm location").click();
    await expect(map).toHaveCount(0);
  }
  async function save() {
    await button(form, "Save").click();
    await expect(form).toHaveCount(0);
  }
  await pin("31.5326, 35.0998");
  await expect(form).toContainText("Hebron");
  await save();
  await expect(row).toContainText("Hebron");

  await button(page, "Edit").click();
  await pin("31.507, 35.027");
  await save();
  await expect(row).toContainText("Dura");
  await expect(row).not.toContainText("Hebron");

  await button(page, "Edit").click();
  await pin("31.903, 35.204");
  await expect(form).toContainText("Outside the delivery area");
  await save();
  await expect(row).not.toContainText(/Dura|Hebron/);
  await button(page, "Edit").click();
  await expect(button(form, "Remove pin")).toBeVisible();
  await button(form, "Remove pin").click();
  await save();
  await page.getByRole("main").getByRole("link", { name: "New parcel" }).click();
  await expect(field(page, "Buyer name")).toHaveValue("Sample Pin Buyer");
  await expect(page.getByRole("textbox", { name: /^Landmark/ })).toHaveValue("Blue gate");
  const destination = page.getByRole("group", { name: "Deliver to" });
  await expect(button(destination, "Pin this location")).toBeVisible();
  await expect(destination).not.toContainText(/Dura|Hebron/);
});

test("a customer needs a name and one way to reach them, and each shop has its own list", async ({ page, context }) => {
  test.setTimeout(60000);
  await start(page, "Sameer");
  await page.goto("/shop/customers");
  await button(page, "Add customer").click();
  const dialog = page.getByRole("dialog");
  await field(dialog, "Name").fill("Sample Customer");
  await button(dialog, "Save").click();
  await expect(field(dialog, "Phone")).toBeFocused();
  await expect(field(dialog, "Phone")).toHaveAccessibleDescription("This field is required.");
  await button(dialog, "Email").click();
  await field(dialog, "Email").fill("sample@abulogi.example");
  await button(dialog, "Save").click();
  await expect(dialog).toBeHidden();
  await expect(rows(page).first()).toContainText("Sample Customer");
  await expect(rows(page).first()).toContainText("sample@abulogi.example");

  // Another shop is open in the same browser at the same time.
  const other = await context.newPage();
  await start(other, "Omar");
  await find(other, "Sample Customer");
  await expect(other.getByText("No matches")).toBeVisible();
  await other.goto("/shop/new");
  await field(other, "Buyer name").fill("Sample");
  await expect(suggestions(other)).toHaveCount(0);
  await field(other, "Buyer name").fill("");
  await expect(suggestions(other).first()).toBeVisible();

  // A new name no longer matches the search, but the person must not disappear.
  await find(page, "Sample Customer");
  await expect(rows(page)).toHaveCount(1);
  await rows(page).click();
  await button(page, "Edit").click();
  await field(dialog, "Name").fill("Renamed Customer");
  await button(dialog, "Save").click();
  await expect(dialog).toBeHidden();
  await expect(rows(page).first()).toContainText("Renamed Customer");

  await switchPerson(page, "Omar");
  await find(page, "Renamed Customer");
  await expect(page.getByText("No matches")).toBeVisible();
});

test("suggestions work with a keyboard, by touch, in Arabic and with Arabic digits", async ({ page, hasTouch }) => {
  await start(page, "Sameer", "ar");
  await page.goto("/shop/new");
  const name = field(page, "اسم المستلم");
  const phone = field(page, "جوال المستلم");

  // People with one name differ by their number.
  await name.pressSequentially("هدى");
  await expect(name).toHaveAttribute("aria-expanded", "true");
  const numbers = await suggestions(page, "العملاء").locator("small").allTextContents();
  expect(numbers.length).toBeGreaterThan(1);
  expect(new Set(numbers).size).toBe(numbers.length);
  await name.press("Escape");
  await expect(suggestions(page, "العملاء")).toHaveCount(0);
  await expect(name).toHaveValue("هدى");

  await name.fill("كر");
  await name.press("ArrowDown");
  await expect(suggestions(page, "العملاء").first()).toHaveAttribute("aria-selected", "true");
  await name.press("Enter");
  await expect(name).toHaveValue("كريم");
  await expect(name).toBeFocused();
  await expect(phone).toHaveValue("56 900 0131");
  await expect(field(page, "أقرب معلم اختياري")).not.toHaveValue("");
  await expect(page).toHaveURL("/shop/new");

  await name.fill("");
  await phone.fill("٠٥٦٩٠٠٠١٢");
  await expect(phone).toHaveValue("56 900 012");
  const aya = suggestions(page, "العملاء").filter({ hasText: "+970 56 900 0122" });
  if (hasTouch) await aya.tap();
  else await aya.click();
  await expect(aya).toHaveCount(0);
  await expect(name).toHaveValue("آية");
  await expect(phone).toHaveValue("56 900 0122");
});

test("after acceptance the shop can correct the customer while the agreed warehouse and price stay fixed", async ({ page }) => {
  await start(page, "Omar");
  const path = "/shop/shipments/ABU-1039";
  await page.goto(path + "/edit");
  const pickup = page.getByRole("group", { name: "Pick up from" });
  await expect(pickup).toHaveText("Warehouse · Beit Jala");
  await expect(pickup.getByRole("button")).toHaveCount(0);
  await expect(field(page, "Delivery fee")).toHaveCount(0);
  await field(page, "Landmark Optional").fill("Opposite the library");
  const update = page.getByRole("checkbox", { name: /^Update .* in Customers$/ });
  await expect(update).not.toBeChecked();
  await update.check();
  await button(page, "Save changes").click();
  await expect(page).toHaveURL(path);
  await expect(page.getByRole("definition").filter({ hasText: "Warehouse · Beit Jala" })).toBeVisible();
  await find(page, "ABU-1039");
  await rows(page).click();
  await expect(page.getByText("Opposite the library", { exact: true })).toBeVisible();
});

test("a draft from before customers were saved still opens", async ({ page }) => {
  await start(page, "Sameer");
  await page.goto("/shop/new");
  await field(page, "Buyer name").fill("Half Typed");
  await field(page, "Landmark").fill("Blue door");
  await expect.poll(() => page.evaluate(() => {
    const key = Object.keys(sessionStorage).find(item => item.startsWith("abulogi.draft."));
    if (!key) return "";
    const draft = JSON.parse(sessionStorage.getItem(key)!);
    delete draft.fields.customerId;
    delete draft.fields.updateCustomer;
    sessionStorage.setItem(key, JSON.stringify(draft));
    return draft.fields.landmark;
  })).toBe("Blue door");
  await page.reload();
  await expect(field(page, "Buyer name")).toHaveValue("Half Typed");
  await expect(field(page, "Landmark")).toHaveValue("Blue door");
});
