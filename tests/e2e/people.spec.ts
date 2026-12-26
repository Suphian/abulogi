import { expect, test } from "@playwright/test";
import { button, field, start } from "./helpers";

test("a signed-out visitor cannot read the simulated inbox", async ({ page }) => {
  await start(page);
  await page.goto("/messages?to=shop");
  await expect(page.getByText("Sign in to see your messages")).toBeVisible();
  await expect(page.getByText(/Khutwa Shoes|Wasla/)).toHaveCount(0);
});

test("dispatch opens a buyer by parcel ID and a shop without payout details", async ({ page }) => {
  await start(page, "Hala");
  await page.goto("/dispatch/parcels/ABU-1020");
  await page.getByRole("link", { name: "Jamal", exact: true }).click();
  await expect(page).toHaveURL(/\/dispatch\/buyers\/ABU-1020$/);
  await expect(page.getByText("Delivered on the first try")).toBeVisible();
  await page.goto("/dispatch/parcels/ABU-1020");
  await page.getByRole("link", { name: "Khutwa Shoes", exact: true }).click();
  await expect(page).toHaveURL(/\/office\/shops\/shop-shoes$/);
  await expect(page.getByText("Waiting for payout")).toHaveCount(0);
  await expect(button(page, /^Past parcels/)).toHaveAttribute("aria-expanded", "false");
  await page.getByRole("link", { name: /When will the order arrive/ }).click();
  await expect(page).toHaveURL(/\/messages\?message=/);
  await button(page, "Answer the shop").click();
  await field(page, "Your answer").fill("Before the end of the day.");
  await button(page, "Save answer").click();
  const thread = page.getByRole("list", { name: /Khutwa Shoes/ });
  await expect(thread.getByText("Before the end of the day.", { exact: true })).toBeVisible();
});

test("the Arabic shop and history tabs stay in Settings", async ({ page }) => {
  await start(page, "Rami", "ar");
  await page.goto("/office/shops");
  await page.getByRole("link", { name: /أحذية خطوة/ }).click();
  await expect(page.getByText("مستحقات بانتظار التحويل")).toBeVisible();
  await button(page, "تعديل").click();
  await expect(field(page, "اسم جهة الاتصال")).toBeVisible();
  await button(page, "رجوع").click();
  await expect(page).toHaveURL(/\/office\/shops\/shop-shoes$/);
  await page.goto("/office/users");
  await page.getByRole("link", { name: "سجل النشاط" }).click();
  await page.getByRole("searchbox", { name: "بحث في السجل" }).fill("يطا");
  await expect(button(page, /توقّف التوصيل مؤقتًا في يطا/)).toBeVisible();
});

test("a merchant cannot open staff profiles, history or another shop's thread", async ({ page }) => {
  await start(page, "Sameer");
  for (const path of ["/dispatch/buyers/ABU-1020", "/office/shops/shop-phones", "/office/history"]) {
    await page.goto(path);
    await expect(page.getByText(/don’t have access/)).toBeVisible();
  }
  await page.goto("/messages");
  await button(page, "Needs an answer").click();
  await expect(button(page, /Khutwa Shoes/)).toBeVisible();
  await expect(page.getByText(/Wasla/)).toHaveCount(0);
});
