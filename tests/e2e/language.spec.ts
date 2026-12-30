import { expect, test, type Page } from "@playwright/test";
import { buyerLink, chooseLanguage, field, offlineTiles, start, trackingNumber, type Language } from "./helpers";

async function checkLanguage(page: Page, lang: Language) {
  await expect(page.locator("html")).toHaveAttribute("lang", lang);
  await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
  const path = new URL(page.url()).pathname;
  const role = path.startsWith("/shop") ? { en: " Merchant", ar: " التاجر" }
    : path.startsWith("/driver") ? { en: " Driver", ar: " السائق" } : null;
  await expect(page, page.url()).toHaveTitle((lang === "ar" ? "أبو لوجي" : "AbuLogi") + (role?.[lang] ?? ""));
  if (role) await expect(page.locator(".ui-brand-role:visible")).toHaveText(role[lang].trim());
  // These pages open with a map, which names its sources the same way in both languages.
  const onMap = /^\/(?:shop\/shipments|b)\/[^/]+$/.test(path);
  if (onMap) {
    await expect(page.getByText(lang === "en" ? "Map unavailable" : "الخريطة غير متاحة"))
      .toBeVisible({ timeout: 20_000 });
  }
  const copy = await page.evaluate(() => {
    const text = [document.body.innerText];
    for (const element of document.querySelectorAll("[aria-label],[title],[alt],input,textarea")) {
      if (!element.getClientRects().length) continue;
      for (const attribute of ["aria-label", "title", "alt", "placeholder"]) {
        text.push(element.getAttribute(attribute) ?? "");
      }
      if (element instanceof HTMLTextAreaElement ||
        (element instanceof HTMLInputElement && ["text", "search", "email", "tel"].includes(element.type))) {
        text.push(element.value);
      }
    }
    return text.join("\n");
  });
  const prose = copy
    .replace(/Support\s*الدعم/g, "")
    .replace(lang === "en" ? "العربية" : "English", "")
    .replace(/\b(?:(?:R-|RF-|TR-)?ABU-\d+|(?:INV|OFF|DEMO)-\d+)\b/g, "")
    .replace(/\b(?:Ford Transit|Skoda Fabia|Honda PCX)\b/g, "")
    .replace(/\b[\w.-]+@abulogi\.example\b|\b[\w.-]+\.csv\b/g, "");
  const visible = onMap ? prose.replace(/\b(?:OpenFreeMap|OpenMapTiles|OpenStreetMap)\b/g, "") : prose;
  const leaks = visible.match(lang === "en" ? /\p{Script=Arabic}+/gu : /[a-z]+/gi);
  expect.soft([...new Set(leaks)], page.url()).toEqual([]);
}

const workspaces = {
  Hala: ["/dispatch", "/dispatch/parcels", "/dispatch/parcels/ABU-1001", "/dispatch/parcels/ABU-1016",
    "/dispatch/parcels/ABU-1025", "/dispatch/exceptions", "/dispatch/manifest/u-driver-1", "/dispatch/import",
    "/features", "/messages"],
  Sameer: ["/shop", "/shop/customers", "/shop/reports", "/shop/shipments/ABU-1017", "/shop/shipments/ABU-1031/edit",
    "/shop/shipments/ABU-1031/label", "/shop/payouts", "/shop/settings"],
  Karam: ["/driver", "/driver?view=available", "/driver?view=parcels", "/driver/stops/ABU-1020", "/driver/stops/ABU-1020/complete", "/driver/shift"],
  Nour: ["/office/users", "/office/shops", "/office/shops?shop=shop-shoes", "/office/rates?view=service",
    "/office/money", "/office/settlements", "/office/reports"],
};

for (const person of ["Hala", "Sameer", "Karam", "Nour"] as const) {
  test(person + " sees one language at a time", async ({ page }) => {
    test.setTimeout(120_000);
    await offlineTiles(page);
    await start(page, person);
    if (person === "Karam") await expect(page.getByRole("group", { name: "Driver trips" })).toHaveCount(0);
    for (const lang of ["en", "ar"] as const) {
      await chooseLanguage(page, lang);
      for (const path of workspaces[person]) {
        await page.goto(path);
        await checkLanguage(page, lang);
      }
    }
  });
}

test("sign-in, tracking and the private buyer page follow the toggle", async ({ page, context }) => {
  const dispatch = await context.newPage();
  await start(dispatch, "Hala");
  const path = await buyerLink(dispatch);
  await offlineTiles(page);
  for (const lang of ["en", "ar"] as const) {
    await start(page, undefined, lang);
    await checkLanguage(page, lang);
    await page.goto(path);
    await checkLanguage(page, lang);
    const number = await page.getByText(trackingNumber).textContent();
    for (const track of ["/track", "/track/1", "/track/" + number]) {
      await page.goto(track);
      await checkLanguage(page, lang);
    }
  }
});

test("switching while editing keeps the logo size and changes only untouched samples", async ({ page }) => {
  await start(page, "Sameer");
  await page.goto("/shop/shipments/ABU-1031/edit");
  const logo = page.getByRole("img", { name: "Abu Logi", exact: true });
  await expect(logo).toBeVisible();
  const size = await logo.boundingBox();
  await expect(field(page, "Buyer name")).toHaveValue("Kareem");
  const landmark = page.locator("input[name=landmark]");
  await landmark.fill("Unit 7");
  await chooseLanguage(page, "ar");
  await expect(field(page, "اسم المستلم")).toHaveValue("كريم");
  await expect(landmark).toHaveValue("Unit 7");
  const arabic = page.getByRole("img", { name: "أبو لوجي", exact: true });
  await expect(arabic).toBeVisible();
  expect(await arabic.boundingBox()).toMatchObject({ width: size?.width, height: size?.height });
});
