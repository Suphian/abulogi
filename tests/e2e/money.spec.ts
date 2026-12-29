import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import {
  button, chooseLanguage, deliver, endShift, field, fillOrder, goToStep, offlineTiles, pinAddress, start, stop, switchPerson, unfold,
} from "./helpers";

async function receipt(page: Page, total: string, service: string, subtotal: string, driver: string, payout: string) {
  const summary = page.getByRole("main").locator("dl").filter({ hasText: "Customer pays" });
  await expect(summary.locator("dt")).toHaveText([
    "Customer pays", "AbuLogi fee (2.5% of \u2066" + total + "\u2069)", "Subtotal after AbuLogi fee",
    "Delivery fee to driver", payout.startsWith("-") ? "Deducted from next payout" : "Merchant payout",
  ]);
  await expect(summary.locator("dd")).toHaveText([total, service, subtotal, driver, payout]);
}

test("on phones the sales total stays visible while fees and COD balances open on demand", async ({ page, isMobile }) => {
  test.skip(!isMobile, "Phone layout");
  await page.setViewportSize({ width: 360, height: 740 });
  await start(page, "Sameer");
  await page.goto("/shop/reports");
  const main = page.getByRole("main");
  await expect(main.getByText("You get", { exact: true })).toBeVisible();
  await expect(main.getByText("COD collected", { exact: true })).toBeHidden();
  await main.getByText("Payment and fees", { exact: true }).click();
  await expect(main.getByText("COD collected", { exact: true })).toBeVisible();
  await button(main, "COD balances").click();
  const balances = page.getByRole("dialog", { name: "COD balances" });
  await expect(balances).toBeVisible();
  await button(balances, "Close").click();
  await expect(balances).toBeHidden();
  await main.getByRole("link", { name: "View payouts" }).click();
  await expect(main.getByText("Owed to you", { exact: true })).toBeVisible();
  await expect(button(main, "Download statement")).toBeEnabled();
});

test("finance can filter and export the money book without crowding the phone work queue", async ({ page, isMobile }) => {
  test.skip(!isMobile, "Phone layout");
  await page.setViewportSize({ width: 360, height: 740 });
  await start(page, "Yazan");
  const main = page.getByRole("main");
  await expect(main.getByRole("link", { name: "Payment follow-ups" })).toBeVisible();
  const csv = button(main, "Download CSV");
  await expect(csv).toBeHidden();
  await button(main, "Filter").click();
  const search = main.getByRole("searchbox", { name: "Search" });
  await search.fill("ABU-1001");
  await expect(main.getByRole("button", { name: /Buyer payment.*ABU-1001/ }).first()).toBeVisible();
  await expect(csv).toBeEnabled();
  await button(main, "Filter").click();
  await expect(csv).toBeHidden();
  await expect(search).toHaveValue("ABU-1001");
  await search.clear();
  await expect(main.getByRole("link", { name: "Payment follow-ups" })).toBeVisible();
});

test("a ₪70 item with ₪10 delivery shows the ₪78 subtotal and leaves the merchant ₪68", async ({ page }) => {
  await start(page, "Sameer");
  await fillOrder(page);
  await field(page, "Item price").fill("70");
  await field(page, "Delivery fee").fill("10");
  const check = () => receipt(page, "₪80", "-₪2", "₪78", "-₪10", "₪68");
  await check();
  await button(page, "Create parcel").click();
  await expect(page).toHaveURL(/\/shop\/shipments\/ABU-\d+$/);
  await unfold(page);
  await check();
});

test("the two prices and the prepaid deduction fit a 360px shop screen in both languages", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-27T08:00:00Z"));
  await page.setViewportSize({ width: 360, height: 800 });
  await start(page, "Sameer");
  await fillOrder(page);
  await field(page, "Item price").fill("200");
  const main = page.getByRole("main");
  await receipt(page, "₪220", "-₪5.50", "₪214.50", "-₪20", "₪194.50");
  await page.getByRole("radio", { name: "Already paid" }).check();
  await receipt(page, "₪20", "-₪0.50", "₪19.50", "-₪20", "-₪0.50");
  await field(page, "Delivery fee").fill("0");
  await button(page, "Create parcel").click();
  await expect(field(page, "Delivery fee")).toBeFocused();
  await field(page, "Delivery fee").fill("24");
  await chooseLanguage(page, "ar");
  const arabic = main.locator("dl").filter({ hasText: "يدفع الزبون" });
  await expect(arabic.locator("dt")).toHaveText([
    "يدفع الزبون", "عمولة أبو لوجي (2.5% من \u2066₪24\u2069)", "المجموع بعد خصم عمولة أبو لوجي",
    "أجرة التوصيل للسائق", "يُخصم من الدفعة القادمة للمتجر",
  ]);
  await expect(arabic.locator("dd")).toHaveText(["₪24", "-₪0.60", "₪23.40", "-₪24", "-₪0.60"]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});

test("the trip updates the suggested fee until the shop sets its own", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-27T08:00:00Z"));
  await start(page, "Sameer");
  await fillOrder(page);
  const fee = field(page, "Delivery fee");
  await expect(fee).toHaveValue("20");
  await goToStep(page, "Parcel");
  await button(page, "Vehicle Any").click();
  const choices = page.getByRole("dialog", { name: "Vehicle" });
  await choices.getByRole("checkbox", { name: "Van", exact: true }).check();
  await button(choices, "Done").click();
  await goToStep(page, "Payment");
  await expect(fee).toHaveValue("24");
  await goToStep(page, "Parcel");
  await page.getByRole("combobox", { name: "Size" }).selectOption("large");
  await goToStep(page, "Payment");
  await expect(fee).toHaveValue("29");
  await goToStep(page, "Parcel");
  const weight = field(page, "Weight");
  await weight.fill("6");
  await goToStep(page, "Payment");
  await expect(fee).toHaveValue("31");
  await goToStep(page, "Route");
  await page.getByRole("radio", { name: "Scheduled" }).check();
  await page.getByLabel("Pickup time", { exact: true }).fill("2026-12-28T21:00");
  await goToStep(page, "Payment");
  await expect(fee).toHaveValue("34");
  await goToStep(page, "Route");
  await pinAddress(page, "31.60, 35.10", "Pick up from");
  await goToStep(page, "Payment");
  await expect.poll(async () => Number(await fee.inputValue())).toBeGreaterThan(34);
  await goToStep(page, "Route");
  await pinAddress(page, "31.60, 35.10");
  // Matching pins remove the distance charge and change the town from Hebron to Halhul.
  await expect(page.getByRole("group", { name: "Deliver to", exact: true })).toContainText("Halhul");
  await goToStep(page, "Payment");
  await expect(fee).toHaveValue("37");
  await fee.fill("27.35");
  await goToStep(page, "Parcel");
  await weight.fill("3");
  await goToStep(page, "Payment");
  await expect(fee).toHaveValue("27.35");
  await page.reload();
  await goToStep(page, "Payment");
  await expect(fee).toHaveValue("27.35");
  await goToStep(page, "Parcel");
  await page.getByRole("combobox", { name: "Size" }).selectOption("small");
  await goToStep(page, "Payment");
  await expect(fee).toHaveValue("27.35");
  await button(page, "Create parcel").click();
  await expect(page).toHaveURL(/\/shop\/shipments\/ABU-\d+$/);
  await unfold(page);
  await receipt(page, "₪177.35", "-₪4.43", "₪172.92", "-₪27.35", "₪145.57");
});

test("a prepaid item still has a delivery receipt and an electronic fee payable to the driver", async ({ page, context }) => {
  test.setTimeout(120_000);
  await offlineTiles(page);
  await start(page, "Hala");
  await page.goto("/dispatch/parcels/ABU-1022");
  const buyer = await context.newPage();
  const link = page.getByRole("link", { name: "Open buyer page" });
  await expect(link).toHaveAttribute("href", /^\/b\/.+/);
  await buyer.goto((await link.getAttribute("href"))!);
  await expect(buyer.getByRole("main")).toContainText(/Item\s*Paid\s*Delivery\s*₪20\s*Total\s*₪20/);

  await switchPerson(page, "Karam");
  await page.goto("/driver/shift");
  await field(page, "Cash handed over").fill("100");
  await endShift(page);
  await stop(page, "ABU-1022");
  await expect(page.getByRole("main")).toContainText(/Your fee\s*₪20/);
  await expect(page.getByRole("main")).not.toContainText(/AbuLogi fee|Merchant payout|Deducted from next payout|₪0\.50/);
  await button(page, "Start delivery").click();
  await deliver(page, 20, "PREPAID-20", 20, "Electronic");
  await expect(buyer.getByRole("main")).toContainText(/Paid\s*₪20/);
  await page.goto("/driver/shift");
  await expect(page.getByRole("main")).toContainText(/Hand over\s*₪0\s*AbuLogi owes you\s*₪20/);
  await field(page, "Cash handed over").fill("0");
  await endShift(page);
  await switchPerson(page, "Yazan");
  await page.goto("/office/close");
  await button(page.getByRole("region", { name: "To match" }), /^Karam .*Electronic payment.*₪20$/).click();
  await button(page, "Match").click();
  await button(page, "Mark driver paid").click();
  await button(page.getByRole("dialog", { name: "Mark driver paid" }), "Confirm").click();
  await expect(page.getByText("Paid to driver", { exact: true })).toBeVisible();
  await expect(button(page, "Mark driver paid")).toHaveCount(0);
});

test("a refund during confirmation releases the payout for a fresh approval", async ({ page, context }) => {
  await start(page, "Yazan");
  await page.goto("/office/settlements?status=approved");
  await button(page, /^Wasla Phone Accessories /).click();
  await field(page, "Transfer reference").fill("NEVER-SENT");
  await button(page, "Mark as sent").click();
  const confirm = page.getByRole("dialog", { name: "Mark as sent" });
  await expect(confirm).toBeVisible();

  const office = await context.newPage();
  await start(office, "Yazan");
  await office.goto("/office/money?parcel=ABU-1005&action=refund");
  await field(office, "Refund number").fill("LATE-REFUND");
  await field(office, "Reason").fill("Full refund");
  await button(office, "Issue refund").click();
  await button(office.getByRole("dialog", { name: "Issue refund" }), "Confirm").click();
  const details = office.getByRole("complementary").or(office.getByRole("dialog"));
  await details.locator("summary").filter({ hasText: "Receipts" }).click();
  await expect(details.getByText("LATE-REFUND", { exact: true })).toBeVisible();
  await button(confirm, "Confirm").click();
  await expect(page.getByText(/The amount changed, so prepare/)).toBeVisible();
  await expect(button(page, "Mark as sent")).toHaveCount(0);
  await expect(page.getByText("NEVER-SENT")).toHaveCount(0);
});

test("finance matches the full carrier transfer and settles the fee once", async ({ page }) => {
  await start(page, "Yazan");
  await page.goto("/office/close?new=1");
  await page.getByRole("checkbox", { name: "ABU-1015" }).check();
  await field(page, "Amount received").fill("141");
  await field(page, "Transfer reference").fill("CARRIER-141");
  await button(page, "Save transfer").click();
  await button(page.getByRole("dialog", { name: "Save transfer" }), "Confirm").click();
  const pay = button(page, "Mark carrier paid");
  await expect(pay).toHaveCount(0);
  await button(page, "Match").click();
  await pay.click();
  const confirm = page.getByRole("dialog", { name: "Mark carrier paid" });
  await expect(confirm).toContainText("₪23");
  await button(confirm, "Confirm").click();
  await expect(page.getByText("Paid to carrier", { exact: true })).toBeVisible();
  await expect(pay).toHaveCount(0);
});

test("an older edit cannot replace a newer fee, even after restoring a draft", async ({ page, context }) => {
  const path = "/shop/shipments/ABU-1031";
  await start(page, "Sameer");
  await page.goto(path + "/edit");
  await field(page, "Landmark Optional").fill("Second gate");
  const newer = await context.newPage();
  await start(newer, "Sameer");
  await newer.goto(path + "/edit");
  await field(newer, "Delivery fee").fill("32");
  await button(newer, "Save changes").click();
  await expect(newer).toHaveURL(path);
  await button(page, "Save changes").click();
  await expect(page.getByText(/The delivery fee changed/).first()).toBeVisible();
  await page.reload();
  await expect(field(page, "Delivery fee")).toHaveValue("32");
  await expect(field(page, "Landmark Optional")).toHaveValue("Second gate");
});

test("the printed manifest and the downloaded CSV both exclude a refused collection", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-27T08:00:00Z"));
  await start(page, "Hala");
  await page.goto("/dispatch/manifest/u-driver-1");
  const file = page.waitForEvent("download");
  await button(page, "Download CSV").click();
  const csv = await readFile(await (await file).path(), "utf8");
  const row = csv.split("\r\n").find(line => line.includes("ABU-1027"));
  expect(row).toContain(',"0.00",');
  await page.emulateMedia({ media: "print" });
  await expect(page.getByRole("row").filter({ hasText: "ABU-1027" })).toContainText("On hold");
});
