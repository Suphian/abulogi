import { expect, test, type Page } from "@playwright/test";
import { button, createOrder, field, fillOrder, goToStep, start, unfold } from "./helpers";
import { stateKey } from "../../src/data/storage";

// Sameer's shop has used INV-237 in the sample data.
const next = "INV-238";
const draftKey = "abulogi.draft.shop-shoes.u-shop-shoes.new";

const invoice = (page: Page) => page.getByRole("group", { name: "Invoice number", exact: true });
const invoiceField = (page: Page) => field(page, "Invoice number");
const submit = (page: Page) => button(page, "Create parcel").click();

/** The number is plain text, and there is nothing to fill in. */
async function expectNumber(page: Page, number = next) {
  await expect(page.getByRole("main").getByText(number, { exact: true })).toBeVisible();
  await expect(invoiceField(page)).toHaveCount(0);
}

async function expectCreated(page: Page, number: string) {
  await expect(page).toHaveURL(/\/shop\/shipments\/ABU-\d+$/);
  await expect(page.getByRole("status").filter({ hasText: "Parcel created" })).toContainText(number);
  await unfold(page);
  await expect(page.getByRole("main").getByText(number, { exact: true })).toBeVisible();
}

test("every way into New parcel already has the invoice number", async ({ page }) => {
  test.setTimeout(90_000);
  await start(page, "Sameer");
  const link = (name: string) => page.getByRole("link", { name, exact: true }).filter({ visible: true });
  async function opens(way: string, open: () => Promise<unknown>, number = next) {
    await test.step(way, async () => {
      await open();
      await expect(page).toHaveURL("/shop/new");
      await goToStep(page, "Payment");
      await expectNumber(page, number);
    });
  }

  await opens("the button on Overview", () => link("New parcel").click());
  await opens("a reload", () => page.reload());
  await opens("back from bulk import", async () => {
    await link("Import orders").click();
    await expect(page).toHaveURL("/shop/new/import");
    await link("Back to New parcel").click();
  });
  await opens("Shipments", async () => {
    await page.goto("/shop/shipments");
    await link("New parcel").click();
  });
  await opens("Ctrl K", async () => {
    await page.goto("/shop/shipments");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.keyboard.press("Control+k");
    await page.getByRole("option", { name: "New parcel", exact: true }).click();
  });
  await opens("the feature map", async () => {
    await page.goto("/features?feature=shop.new");
    await button(page.getByRole("complementary").or(page.getByRole("dialog")), "Open").click();
  });

  // The same person, now also a dispatcher.
  await page.evaluate(key => {
    const state = JSON.parse(localStorage.getItem(key)!);
    state.users.find((user: { id: string }) => user.id === "u-shop-shoes").roles.push("dispatcher");
    localStorage.setItem(key, JSON.stringify(state));
  }, stateKey);
  await opens("Today, for a dispatcher who also sells", async () => {
    await page.goto("/dispatch");
    await button(page, "More actions").click();
    await page.getByRole("menuitem", { name: "New parcel", exact: true }).click();
  });

  await page.evaluate(key => {
    const state = JSON.parse(localStorage.getItem(key)!);
    state.parcels = state.parcels.filter((parcel: { shopId: string }) => parcel.shopId !== "shop-shoes");
    localStorage.setItem(key, JSON.stringify(state));
  }, stateKey);
  await opens("a shop's first parcel", async () => {
    await page.goto("/shop/shipments");
    await link("New parcel").click();
  }, "INV-1");
});

test("two parcels in a row get their own numbers and keep them when edited", async ({ page }) => {
  await start(page, "Sameer");
  const first = await createOrder(page);
  await expect(page.getByRole("main").getByText(next, { exact: true })).toBeVisible();
  await fillOrder(page);
  await expectNumber(page, "INV-239");
  await submit(page);
  await expectCreated(page, "INV-239");

  await page.goto("/shop/shipments/" + first + "/edit");
  await expectNumber(page);
  await expect(button(invoice(page), "Change")).toHaveCount(0);
  await field(page, "Weight").fill("1.8");
  await button(page, "Save changes").click();
  await expect(page).toHaveURL("/shop/shipments/" + first);
  await unfold(page);
  await expect(page.getByRole("main").getByText(next, { exact: true })).toBeVisible();
});

test("a shop can use its own number, or go back to AbuLogi's", async ({ page }) => {
  await start(page, "Sameer");
  await fillOrder(page);
  await button(invoice(page), "Change").click();
  await expect(invoiceField(page)).toBeFocused();
  await invoiceField(page).fill("SHOP-7");
  await button(invoice(page), "Cancel").click();
  await expectNumber(page);
  await expect(button(invoice(page), "Change")).toBeFocused();

  await button(invoice(page), "Change").click();
  await invoiceField(page).fill("SHOP-7");
  await invoiceField(page).fill("");
  await submit(page);
  await expectCreated(page, next);

  await fillOrder(page);
  await button(invoice(page), "Change").click();
  await invoiceField(page).fill("SHOP-7");
  await submit(page);
  await expectCreated(page, "SHOP-7");
});

test("only a number the merchant typed can be refused, even from a restored draft", async ({ page }) => {
  await start(page, "Sameer");
  // Exactly what the version before this one left in the tab.
  const draft = (invoiceNumber: string) => JSON.stringify({ submitKey: "2966048178-3580584890", fields: {
    name: "Test Buyer", phone: "0569000999", areaId: "hebron", locality: "Hebron", landmark: "Opposite the sample shop",
    mapPin: "", contents: "Running shoes", size: "small", invoiceNumber,
    payment: "on_delivery", itemAgorot: "150", feeAgorot: "20", prepaidAgorot: "",
  } });
  const restore = async (invoiceNumber: string) => {
    await page.evaluate(([key, value]) => sessionStorage.setItem(key, value), [draftKey, draft(invoiceNumber)]);
    await page.goto("/shop/new");
    await expect(field(page, "Buyer name")).toHaveValue("Test Buyer");
    await goToStep(page, "Parcel");
    // That version did not ask for a weight yet.
    await field(page, "Weight").fill("0.9");
    await goToStep(page, "Payment");
  };

  await restore(" inv-237 ");
  await submit(page);
  await expect(invoiceField(page)).toBeFocused();
  await expect(invoiceField(page)).toHaveAccessibleDescription(/already in use/);
  await expect(page).toHaveURL("/shop/new");
  await button(invoice(page), "Cancel").click();
  await expectNumber(page);

  await restore("");
  await expectNumber(page);
  await submit(page);
  await expectCreated(page, next);
});

test("a number taken meanwhile is replaced, and the confirmation shows the one used", async ({ page, context }) => {
  await start(page, "Sameer");
  await fillOrder(page);
  await expectNumber(page);
  const other = await context.newPage();
  await start(other, "Sameer");
  await createOrder(other);
  await expectNumber(page, "INV-239");

  // Take that one too, this time without the open form hearing about it.
  await page.evaluate(key => {
    const state = JSON.parse(localStorage.getItem(key)!);
    state.parcels.push({ ...state.parcels.at(-1), id: "ABU-" + state.nextParcelNumber++,
      submitKey: "elsewhere", buyerToken: "elsewhere", invoiceNumber: "INV-239" });
    localStorage.setItem(key, JSON.stringify(state));
  }, stateKey);
  await expectNumber(page, "INV-239");
  await submit(page);
  await expectCreated(page, "INV-240");
});

test("the number reads the same in Arabic and can be changed", async ({ page }) => {
  await start(page, "Sameer", "ar");
  await page.goto("/shop/new");
  await goToStep(page, "Payment");
  const number = page.getByRole("main").getByText(next, { exact: true });
  await expect(number).toBeVisible();
  await expect(number).toHaveAttribute("dir", "ltr");
  await expect(page.getByText("رقم الفاتورة", { exact: true })).toBeVisible();
  const group = page.getByRole("group", { name: "رقم الفاتورة", exact: true });
  await button(group, "تغيير").click();
  await expect(field(page, "رقم الفاتورة")).toBeFocused();
  await button(group, "إلغاء").click();
  await expect(number).toBeVisible();
  await expect(field(page, "رقم الفاتورة")).toHaveCount(0);
});
