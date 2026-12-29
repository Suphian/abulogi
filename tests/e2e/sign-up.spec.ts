import { expect, test, type Page } from "@playwright/test";
import { button, chooseLanguage, createOrder, field, offlineTiles, start } from "./helpers";

// Made-up numbers that no sample person has.
const newPhone = "0599000097";
const heading = (page: Page) => page.getByRole("heading", { level: 1 });
const countryCode = (page: Page) => button(page, /^Country code/);

async function enterCode(page: Page) {
  const main = page.getByRole("main");
  await main.getByRole("textbox").fill(await main.getByText(/^\d{6}$/).innerText());
  await main.locator("[type=submit]").click();
}

// Sign-in has shortcuts with the same names, so wait for the page to change.
async function choose(page: Page, kind: "Merchant" | "Driver") {
  await page.getByRole("link", { name: "Create account" }).click();
  await expect(heading(page)).toHaveText("Create account");
  await button(page, kind).click();
}

async function confirmPhone(page: Page, kind: "Merchant" | "Driver", phone = newPhone) {
  await start(page);
  await choose(page, kind);
  await field(page, "Mobile number").fill(phone);
  await button(page, "Get code").click();
  await enterCode(page);
}

async function signIn(page: Page, identity: string) {
  await field(page, "Email or phone number").fill(identity);
  await page.getByLabel("Password", { exact: true }).fill("demo");
  await button(page, "Get code").click();
  await enterCode(page);
}

async function requestToDrive(page: Page) {
  await offlineTiles(page);
  await confirmPhone(page, "Driver");
  await field(page, "Your name").fill("Nabil");
  await page.getByRole("radio", { name: "Car" }).check();
  await button(page, "Continue").click();
  await page.getByRole("checkbox", { name: "Hebron" }).check();
  await button(page, "Send request").click();
  await expect(heading(page)).toHaveText("Waiting for approval");
}

async function openRequest(page: Page) {
  await start(page, "Rami");
  await page.goto("/office");
  await page.getByRole("link", { name: /^Drivers to approve/ }).click();
  await button(page, /^Nabil/).click();
  await expect(page.getByRole("definition").filter({ hasText: /^Car$/ })).toBeVisible();
}

async function pinShop(page: Page, point: string) {
  const group = page.getByRole("group", { name: "Pickup location", exact: true });
  await button(group, /^(Pin this location|Change)$/).click();
  const map = page.getByRole("dialog", { name: "Pickup location" });
  await field(map, "Or paste a map link").fill(point);
  await button(map, "Confirm location").click();
  await expect(map).toHaveCount(0);
}

const pickup = (page: Page) => button(page, /^Pick up from ./);

test("a merchant signs up, sends a parcel and adds bank details later", async ({ page }) => {
  await offlineTiles(page);
  await confirmPhone(page, "Merchant");
  await button(page, "Create account").click();
  await expect(field(page, "Shop name")).toBeFocused();
  await expect(page.getByText("This field is required.")).toBeVisible();
  await field(page, "Shop name").fill("Test Shop");
  await field(page, "Your name").fill("Test Merchant");
  await expect(page.getByRole("combobox", { name: "Town or neighborhood" })).toHaveCount(0);
  await expect(field(page, "Landmark")).toHaveCount(0);
  await button(page, "Create account").click();
  await expect(button(page, "Pin this location")).toBeFocused();
  await expect(page.getByText("Pin the pickup location.")).toBeVisible();
  await pinShop(page, "31.5801, 35.1002");
  await expect(page.getByText("Halhul", { exact: true })).toBeVisible();
  await button(page, "Create account").click();
  await expect(page).toHaveURL("/shop");
  await expect(page.getByRole("main")).toContainText("Test Shop");
  // The arrow leads back to the shop, never into the finished steps.
  await page.getByRole("link", { name: "New parcel", exact: true }).click();
  await page.getByRole("link", { name: "Back to Overview", exact: true }).click();
  await expect(page).toHaveURL("/shop");
  await page.goto("/sign-up");
  await expect(page).toHaveURL("/shop");

  await page.goto("/shop/new");
  await expect(pickup(page)).toHaveAccessibleName("Pick up from Store · Halhul");
  await createOrder(page);
  await expect(pickup(page)).toHaveAccessibleName("Pick up from Store · Halhul");
  // The only pickup location can be corrected, but not removed.
  await page.goto("/shop/settings");
  await expect(button(page, "Edit Store")).toBeVisible();
  await expect(button(page, "Options for Store")).toHaveCount(0);
  await button(page, "Edit Store").click();
  const edit = page.getByRole("dialog", { name: "Edit location" });
  await expect(field(edit, "Name")).toHaveValue("Store");
  await expect(button(edit, "Remove")).toHaveCount(0);
  await button(edit, "Close").click();
  await page.goto("/shop/payouts");
  await field(page, "Bank").fill("Test Bank");
  await field(page, "Last 4 digits").fill("1234");
  await button(page, "Save").click();
  await expect(field(page, "Last 4 digits")).toHaveCount(0);
});

test("a new driver sees only a waiting screen until staff approve", async ({ page, context }) => {
  await requestToDrive(page);
  for (const path of ["/driver", "/messages", "/sign-in"]) {
    await page.goto(path);
    await expect(heading(page)).toHaveText("Waiting for approval");
  }
  const staff = await context.newPage();
  await openRequest(staff);
  await button(staff, "Approve driver").click();
  // The waiting page opens by itself.
  await expect(page).toHaveURL("/driver");
  await expect(heading(page)).toHaveText("Deliveries");
  await page.goto("/driver?view=overview");
  const online = page.getByRole("switch", { name: "Notifications", exact: true });
  await expect(online).not.toBeChecked();
  await online.check();
  await expect(online).toBeChecked();
});

test("a declined driver is told, and staff can still approve", async ({ page, context }) => {
  await requestToDrive(page);
  const staff = await context.newPage();
  await openRequest(staff);
  await button(staff, "Decline").click();
  await expect(heading(page)).toHaveText("Request declined");
  await page.goto("/driver");
  await expect(heading(page)).toHaveText("Request declined");
  await button(staff, "Approve driver").click();
  await expect(heading(page)).toHaveText("Deliveries");
});

test("an unknown phone at sign-in leads to sign-up and is not asked for again", async ({ page }) => {
  await start(page);
  await signIn(page, "+972 59 900 0097");
  await expect(page.getByText("No account yet")).toBeVisible();
  await expect(page.getByRole("main")).toContainText("+972 59 900 0097");
  await choose(page, "Merchant");
  await expect(heading(page)).toHaveText("Your shop");
  await page.getByRole("link", { name: "Back" }).click();
  await expect(field(page, "Mobile number")).toHaveValue("59 900 0097");
  await expect(countryCode(page)).toContainText("+972");
});

test("an unknown email at sign-in belongs to the new account", async ({ page }) => {
  await offlineTiles(page);
  const email = "new@abulogi.example";
  await start(page);
  await signIn(page, email);
  await choose(page, "Merchant");
  await expect(page.getByRole("main")).toContainText(email);
  await field(page, "Mobile number").fill(newPhone);
  await button(page, "Get code").click();
  await enterCode(page);
  await field(page, "Shop name").fill("Test Shop");
  await field(page, "Your name").fill("Test Merchant");
  await pinShop(page, "31.778, 35.23");
  await expect(page.getByText("We don’t pick up here. Move the pin.")).toBeVisible();
  await button(page, "Create account").click();
  await expect(button(page, "Change")).toBeFocused();
  await pinShop(page, "31.5801, 35.1002");
  await expect(page.getByText("Halhul", { exact: true })).toBeVisible();
  await button(page, "Create account").click();
  await expect(page).toHaveURL("/shop");

  const tab = await page.context().newPage();
  await tab.goto("/sign-in");
  await signIn(tab, email);
  await expect(tab).toHaveURL("/shop");
  await expect(tab.getByRole("main")).toContainText("Test Shop");
});

test("closing the page halfway loses nothing", async ({ page, context }) => {
  await confirmPhone(page, "Driver");
  await field(page, "Your name").fill("Nabil");
  await page.getByRole("radio", { name: "Car" }).check();
  await page.close();
  const again = await context.newPage();
  await again.bringToFront();
  await again.goto("/sign-up");
  await expect(heading(again)).toHaveText("Where do you deliver?");
  await again.getByRole("link", { name: "Back" }).click();
  await expect(field(again, "Your name")).toHaveValue("Nabil");
  await expect(again.getByRole("radio", { name: "Car" })).toBeChecked();
});

test("an invited phone opens its invitation, whatever they chose", async ({ page }) => {
  await confirmPhone(page, "Driver", "0599000016");
  await expect(heading(page)).toHaveText("You’re invited to AbuLogi");
  await button(page, "Accept invitation").click();
  await expect(page).toHaveURL("/dispatch");
});

test("a phone with an account goes to sign-in, under either code", async ({ page }) => {
  await start(page);
  await choose(page, "Merchant");
  await countryCode(page).click();
  await page.getByRole("menuitemcheckbox", { name: /Israel/ }).click();
  await field(page, "Mobile number").fill("0599000001");
  await button(page, "Get code").click();
  await enterCode(page);
  await expect(page).toHaveURL("/sign-in");
  await expect(page.getByText("You already have an account")).toBeVisible();
  await expect(field(page, "Email or phone number")).toHaveValue("59 900 0001");
  await expect(countryCode(page)).toContainText("+972");
});

test("every step fits the screen in Arabic", async ({ page }) => {
  const main = page.getByRole("main");
  async function check(title: string) {
    await expect(heading(page)).toHaveText(title);
    expect((await main.innerText()).replace("English", ""), title).not.toMatch(/[A-Za-z]/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), title)
      .toBeLessThanOrEqual(0);
  }
  await page.goto("/sign-up");
  await chooseLanguage(page, "ar");
  await check("إنشاء حساب");
  await button(page, "تاجر").click();
  await check("رقم جوالك");
  await field(page, "رقم الجوال").fill(newPhone);
  await button(page, "احصل على الرمز").click();
  await check("أدخل الرمز");
  await enterCode(page);
  await check("متجرك");
  await page.getByRole("link", { name: "رجوع" }).click();
  await check("رقم جوالك");
  await page.getByRole("link", { name: "رجوع" }).click();
  await button(page, "سائق").click();
  await check("عنك");
  await field(page, "اسمك").fill("نبيل");
  await page.getByRole("radio", { name: "سيارة" }).check();
  await button(page, "متابعة").click();
  await check("أين توصّل الطرود؟");
  await page.getByRole("checkbox", { name: "الخليل" }).check();
  await button(page, "إرسال الطلب").click();
  await check("بانتظار الموافقة");
});
