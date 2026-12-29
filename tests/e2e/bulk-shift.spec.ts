import { expect, test } from "@playwright/test";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { readFile } from "node:fs/promises";
import { button, endShift, field, start, switchPerson } from "./helpers";

test("import immediate and scheduled pickups from Excel and show one QR per parcel", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-25T10:00:00Z"));
  await start(page, "Sameer");
  await page.goto("/shop/new");
  await page.getByRole("link", { name: "Import orders" }).click();
  const download = page.waitForEvent("download");
  await button(page, "Excel template").click();
  const files = unzipSync(await readFile(await (await download).path()));
  const path = "xl/worksheets/sheet1.xml";
  const original = strFromU8(files[path]);
  expect(Array.from(original.matchAll(/<t>([^<]+)<\/t>/g), match => match[1])).toEqual([
    "Invoice", "Name", "Phone", "Area", "Town", "Landmark", "Contents", "Size", "Payment", "Item price", "Delivery fee", "Pickup time",
  ]);
  const rows = [2, 3].map(n => {
    const values = ["BULK-" + n, "Example", "0599000011", "hebron", "Hebron", "School", "Boots", "small", n === 2 ? "COD" : "prepaid", "200", "20",
      n === 2 ? "" : "2026-12-26 16:45"];
    return '<row r="' + n + '">' + values.map((v, i) => '<c r="' + String.fromCharCode(65 + i) + n +
      '" t="inlineStr"><is><t>' + v + '</t></is></c>').join("") + "</row>";
  }).join("");
  files[path] = strToU8(original.replace("</sheetData>", rows + "</sheetData>"));
  const file = page.locator("input[type=file]");
  await file.setInputFiles({ name: "orders.xlsx", mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    buffer: Buffer.from(zipSync(files)) });
  await expect(page.getByText("BULK-2", { exact: true })).toBeVisible();
  await expect(page.getByText("ASAP", { exact: true })).toBeVisible();
  await expect(page.getByText("16:45", { exact: true })).toBeVisible();
  const review = page.getByRole("main");
  await expect(review).toContainText(/BULK-2.*₪200.*₪20.*₪220/);
  await expect(review).toContainText(/BULK-3.*Prepaid.*₪20.*Ready/);
  await button(page, "Create 2 parcels").click();
  await page.getByRole("link", { name: "Show pickup QR codes" }).click();
  await expect(page.getByText("1 of 2")).toBeVisible();
  const main = page.getByRole("main");
  const first = await main.getByText(/^ABU-\d+$/).textContent();
  await button(page, "Next").click();
  await expect(main.getByText("2 of 2")).toBeVisible();
  await expect(main.getByText(first!, { exact: true })).toHaveCount(0);
  await expect(main).not.toContainText(/59 ?900 ?0011/);
});

test("a bad CSV row blocks the batch and lets the merchant replace it", async ({ page }) => {
  await start(page, "Sameer");
  await page.goto("/shop/new/import");
  const sheet = "Invoice,Name,Phone,Area,Town,Landmark,Contents,Size,Payment,Item price,Delivery fee\n" +
    "CSV-1,Sample,0599000011,Hebron,Hebron,School,Shoes,Small,COD,25,10\n";
  await page.locator("input[type=file]").setInputFiles({ name: "test.csv", mimeType: "text/csv",
    buffer: Buffer.from(sheet + "CSV-1,Sample,0599000011,Hebron,Hebron,School,Shoes,Small,COD,25,10") });
  await expect(button(page, "Create 2 parcels")).toBeDisabled();
  await page.locator("input[type=file]").setInputFiles({ name: "fees.csv", mimeType: "text/csv",
    buffer: Buffer.from(sheet + "CSV-2,Sample,0599000011,Hebron,Hebron,School,Shoes,Small,prepaid,90,0") });
  await expect(page.getByRole("main")).toContainText(/Delivery fee · /);
  await expect(button(page, "Create 2 parcels")).toBeDisabled();
  for (const missing of [sheet.replace("Item price,Delivery fee", "Amount").replace(",25,10", ",25"),
    sheet.replace(",25,10", ",25,")]) {
    await page.locator("input[type=file]").setInputFiles({ name: "missing.csv", mimeType: "text/csv", buffer: Buffer.from(missing) });
    await expect(page.getByText("Enter a delivery fee")).toBeVisible();
    await expect(button(page, "Create parcel")).toBeDisabled();
  }
  const late = sheet.replace("Delivery fee", "Delivery fee,Pickup time") +
    "CSV-2,Sample,0599000011,Hebron,Hebron,School,Shoes,Small,COD,25,10,2000-01-01 12:00";
  await page.locator("input[type=file]").setInputFiles({ name: "late.csv", mimeType: "text/csv", buffer: Buffer.from(late) });
  await expect(page.getByText(/Choose a pickup time within the next 14 days/)).toBeVisible();
  await expect(button(page, "Create 2 parcels")).toBeDisabled();
  await button(page, "Preview sample orders").click();
  await expect(button(page, "Create 2 parcels")).toBeEnabled();
});

test("Arabic import fits a phone and leads to the pickup codes", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 760 });
  await start(page, "Sameer", "ar");
  await page.goto("/shop/new/import");
  await button(page, "معاينة طلبات تجريبية").click();
  const main = page.getByRole("main");
  await expect(main.getByText("مستلم تجريبي أ", { exact: true })).toBeVisible();
  expect(await main.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  await button(page, /إنشاء الطرود/).click();
  await page.getByRole("link", { name: "عرض رموز الاستلام" }).click();
  await expect(main.getByRole("img", { name: "رمز الطرد" })).toBeVisible();
  await button(page, "التالي").click();
  await expect(main.getByText("2 من 2")).toBeVisible();
});

test("shift close requires explicit parcel review and reports the driver to dispatch", async ({ page }) => {
  await start(page, "Karam");
  await page.goto("/driver/shift");
  await expect(page.getByRole("main")).toContainText(/Collected\s*₪120\s*You keep\s*₪20\s*Hand over\s*₪100/);
  await field(page, "Cash handed over").fill("100");
  await button(page, "End shift").click();
  await expect(page.getByText("Check each parcel before closing.")).toBeVisible();
  await endShift(page);
  await switchPerson(page, "Hala");
  await page.goto("/dispatch/exceptions");
  await expect(page.getByText("Still with drivers after shift")).toBeVisible();
  await expect(page.getByText("Next shift delivery").first()).toBeVisible();
});
