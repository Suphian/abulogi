import { expect, test } from "@playwright/test";
import { button, field, start } from "./helpers";

for (const lang of ["en", "ar"] as const) {
  test("the parcel page aligns contact and record labels in " + lang, async ({ page, isMobile }) => {
    if (isMobile) await page.setViewportSize({ width: 360, height: 800 });
    await start(page, "Hala", lang);
    await page.goto("/dispatch/parcels/ABU-1020");
    const main = page.getByRole("main");
    const arabic = lang === "ar";
    await expect(main.getByText(arabic ? "متى يصل الطلب؟" : "When will the order arrive?")).toHaveCount(1);
    await expect(main.locator('[data-variant="primary"]')).toHaveText(arabic ? "الرد" : "Answer");
    await expect(main.locator("section h2")).toHaveText(arabic
      ? ["بحاجة إلى متابعة", "التفاصيل", "جهات الاتصال", "تتبّع الطرد", "الطلب", "أين المبلغ؟", "السجل"]
      : ["Needs action", "Details", "People", "Tracking", "Order", "Where the money is", "History"]);
    await expect(main.getByRole("link", { name: arabic ? /^السائق كرم/ : /^Driver Karam/ }))
      .toHaveAttribute("href", "/dispatch?driver=u-driver-1");
    const layout = await main.evaluate(async root => {
      await document.fonts.ready;
      const edge = document.dir === "rtl" ? "right" : "left";
      const positions = (selector: string) => new Set([...root.querySelectorAll(selector)]
        .map(element => Math.round(element.getBoundingClientRect()[edge]))).size;
      const gaps = [...root.querySelectorAll(".ui-line-info")].map(line =>
        Math.abs(line.querySelector(".ui-line-icon")!.getBoundingClientRect().top -
          line.querySelector(".ui-line-title")!.getBoundingClientRect().top));
      return {
        labels: positions("dt, .ui-line-icon"), values: positions("dd, .ui-line-title"), gaps,
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      };
    });
    expect(layout).toEqual({ labels: 1, values: 1, gaps: [0, 0, 0], overflow: 0 });
  });
}

test("answering a question moves it to Issues and a logged call has a recipient and message", async ({ page }) => {
  await start(page, "Hala");
  await page.goto("/dispatch/parcels/ABU-1020");
  const main = page.getByRole("main");
  const dialog = page.getByRole("dialog");
  const issues = main.locator("section").filter({ has: page.getByRole("heading", { name: "Issues" }) });
  await button(main, "Open claim").click();
  await field(dialog, "Note").fill("Checking the packaging");
  await button(dialog, "Open claim").click();
  await expect(issues.getByText("Checking the packaging")).toBeVisible();
  await expect(button(issues, "Resolve claim")).toHaveAttribute("data-variant", "quiet");
  await expect(main.locator('[data-variant="primary"]')).toHaveText("Answer");
  await button(main, "Answer").click();
  await field(dialog, "Reply").fill("Before closing");
  await button(dialog, "Save reply").click();
  await expect(dialog).toBeHidden();
  await expect(main.locator('[data-variant="primary"]')).toHaveText("Resolve claim");
  await expect(main.getByText("Checking the packaging")).toHaveCount(1);
  await expect(issues.locator("dt")).toHaveText(["Type", "Topic", "From", "Message", "Time", "Status", "Reply"]);
  await expect(issues.locator("dd")).toHaveText(["Help", "Where is my parcel?", "Khutwa Shoes",
    "When will the order arrive?", /.+/, "Resolved", "Before closing"]);
  await expect(main.getByText("When will the order arrive?")).toHaveCount(1);
  await button(main, "Log a call").click();
  await dialog.getByRole("combobox", { name: "Who" }).selectOption("shop");
  await field(dialog, "Note").fill("Confirmed the entrance");
  await button(dialog, "Log a call").click();
  const calls = main.locator("section").filter({ has: page.getByRole("heading", { name: "Calls" }) });
  await expect(calls.locator("dt")).toHaveText(["From", "To", "Message", "Time"]);
  await expect(calls.locator("dd")).toHaveText(["Hala", "Shop", "Confirmed the entrance", /.+/]);
  await expect(main.getByText("Confirmed the entrance")).toHaveCount(1);
});

test("a signed-out visitor cannot read the simulated inbox", async ({ page }) => {
  await start(page);
  await page.goto("/messages?to=shop");
  await expect(page.getByText("Sign in to see your messages")).toBeVisible();
  await expect(page.getByText(/Khutwa Shoes|Wasla/)).toHaveCount(0);
});

test("dispatch opens a buyer by parcel ID and a shop without payout details", async ({ page }) => {
  await start(page, "Hala");
  await page.goto("/dispatch/parcels/ABU-1020");
  await page.getByRole("link", { name: "Buyer Jamal", exact: true }).click();
  await expect(page).toHaveURL(/\/dispatch\/buyers\/ABU-1020$/);
  await expect(page.getByText("Delivered on the first try")).toBeVisible();
  await page.goto("/dispatch/parcels/ABU-1020");
  await page.getByRole("link", { name: "Shop Khutwa Shoes", exact: true }).click();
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
