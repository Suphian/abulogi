import { expect, test, type Page } from "@playwright/test";
import { brokenNumbers, button, field, fillOrder, goToStep, start, switchPerson } from "./helpers";

const number = (page: Page) => field(page, "Buyer phone");
const code = (page: Page) => button(page, /^Country code/);

async function create(page: Page) {
  await goToStep(page, "Payment");
  await button(page, "Create parcel").click();
  await expect(page).toHaveURL(/\/shop\/shipments\/ABU-\d+$/);
  return new URL(page.url()).pathname.split("/").pop()!;
}

// Everything dispatch can open to reach the buyer.
async function contacts(page: Page, id: string) {
  await switchPerson(page, "Hala");
  await page.goto("/dispatch/parcels/" + id);
  await button(page, "Contact Test Buyer").click();
  const dialog = page.getByRole("dialog", { name: "Contact Test Buyer" });
  const links = await dialog.getByRole("link").evaluateAll(items => items.map(item => item.getAttribute("href")!));
  return links.filter(href => !href.includes("/maps/"));
}

test("a number looks the same however it is typed or pasted", async ({ page }) => {
  await start(page, "Sameer");
  await page.goto("/shop/new");
  for (const text of ["0599000088", "599000088", "970599000088", "00970 599 000 088", "٠٥٩٩٠٠٠٠٨٨", "+972-59-900-0088"]) {
    for (const enter of ["pressSequentially", "fill"] as const) {
      await number(page).fill("");
      await number(page)[enter](text);
      await expect(number(page), text).toHaveValue("59 900 0088");
      await expect(code(page), text).toContainText(text.startsWith("+972") ? "+972" : "+970");
    }
  }

  // Fix one digit in the middle. The caret stays there.
  const caret = () => number(page).evaluate((input: HTMLInputElement) => input.selectionStart);
  await number(page).evaluate((input: HTMLInputElement) => input.setSelectionRange(4, 4));
  await page.keyboard.press("Backspace");
  await expect(number(page)).toHaveValue("59 000 088");
  await page.keyboard.type("1");
  await expect(number(page)).toHaveValue("59 100 0088");
  expect(await caret()).toBe(4);
});

test("WhatsApp opens the number and the code the merchant gave", async ({ page }) => {
  await start(page, "Sameer");
  await fillOrder(page);
  await goToStep(page, "Route");
  await number(page).fill("0599000088");
  await code(page).click();
  await page.getByRole("menuitemcheckbox", { name: /Israel/ }).click();
  await expect(code(page)).toContainText("+972");
  await expect(number(page)).toHaveValue("59 900 0088");
  const id = await create(page);
  if (await page.evaluate(() => matchMedia("(width < 64rem)").matches)) {
    await page.locator("summary").filter({ hasText: "Test Buyer" }).click();
  }
  await expect(page.getByRole("link", { name: "+972 59 900 0088" })).toBeVisible();
  expect(await contacts(page, id)).toEqual(["tel:+972599000088", "https://wa.me/972599000088"]);

  // Another number for WhatsApp only.
  await switchPerson(page, "Sameer");
  await page.goto("/shop/shipments/" + id + "/edit");
  await expect(code(page)).toContainText("+972");
  await button(page, "Different WhatsApp").click();
  await field(page, "WhatsApp").fill("00962 79 000 0088");
  await expect(field(page, "WhatsApp")).toHaveValue("79 000 0088");
  await button(page, "Save changes").click();
  await expect(page).toHaveURL("/shop/shipments/" + id);
  expect(await contacts(page, id)).toEqual(["tel:0599000088", "https://wa.me/962790000088"]);
});

test("an email alone is enough to reach a buyer", async ({ page }) => {
  await start(page, "Sameer");
  await fillOrder(page);
  await goToStep(page, "Route");
  await number(page).fill("");
  await goToStep(page, "Payment");
  await button(page, "Create parcel").click();
  await expect(button(page, "Route")).toHaveAttribute("aria-current", "step");
  await expect(number(page)).toBeFocused();
  await button(page, "Email").click();
  await field(page, "Email").fill("buyer@example.test");
  const id = await create(page);
  expect(await contacts(page, id)).toEqual(["mailto:buyer@example.test"]);
});

for (const lang of ["en", "ar"] as const) {
  test(lang + " · numbers stay whole on the smallest phone", async ({ page }) => {
    // The seeded manifest depends on which stops are due today in Hebron.
    await page.clock.setFixedTime(new Date("2026-12-27T08:00:00Z"));
    await page.setViewportSize({ width: 360, height: 780 });
    await start(page, "Nour", lang);
    for (const path of ["/office/users", "/office/shops", "/dispatch/parcels/ABU-1020", "/dispatch/manifest/u-driver-1"]) {
      await page.goto(path);
      const numbers = page.getByRole("main").getByText(/\+970 5\d \d{3} \d{4}/).filter({ visible: true });
      if (path.startsWith("/dispatch/manifest/")) {
        // Paper handoffs have no private numbers, even for authorized staff.
        await expect(page.getByRole("main").getByText("ABU-1020", { exact: true }).first()).toBeVisible();
        await expect(numbers).toHaveCount(0);
        continue;
      }
      await expect(numbers.first(), path).toBeVisible();
      expect(await brokenNumbers(page), path).toEqual([]);
    }
  });
}

test("sign-in takes an email or a number in one box", async ({ page }) => {
  await start(page);
  const identity = field(page, "Email or phone number");
  await identity.pressSequentially("name@example.test");
  await expect(identity).toHaveValue("name@example.test");
  await expect(code(page)).toHaveCount(0);
  await identity.fill("");
  await identity.pressSequentially("0599000001");
  await expect(identity).toHaveValue("59 900 0001");
  await expect(code(page)).toContainText("+970");
  await page.getByLabel("Password", { exact: true }).fill("demo");
  await button(page, "Get code").click();
  await expect(field(page, "6-digit code")).toBeVisible();
});
