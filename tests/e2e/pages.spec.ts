import { expect, test, type Page } from "@playwright/test";
import { brokenNumbers, buyerLink, offlineTiles, start, trackingNumber, type Language, type Person } from "./helpers";

// Independent permission expectations. Each account represents one role.
const shop = ["Sameer"];
const driver = ["Karam"];
const dispatch = ["Hala", "Nour"];
const office = ["Nour", "Rami", "Yazan", "Maha"];
const admin = ["Nour", "Rami"];
const finance = ["Nour", "Yazan"];
const roles = ["Sameer", "Karam", "Hala", "Nour", "Rami", "Yazan", "Maha"] as const;

// `tab` is the chosen tab for people who have more than one in that section.
type Route = { path: string; en: string; ar: string; allow: string[]; tab?: string };
const routes: Route[] = [
  { path: "/shop", en: "Overview", ar: "نظرة عامة", allow: shop },
  { path: "/shop/customers", en: "Customers", ar: "العملاء", allow: shop },
  { path: "/shop/reports", en: "Sales reports", ar: "تقارير المبيعات", allow: shop },
  { path: "/shop/services", en: "Services", ar: "الخدمات", allow: shop },
  { path: "/shop/settings", en: "Shop settings", ar: "إعدادات المتجر", allow: shop },
  { path: "/shop/new", en: "New parcel", ar: "طرد جديد", allow: shop },
  { path: "/shop/shipments", en: "Shipments", ar: "الشحنات", allow: shop },
  { path: "/shop/shipments/ABU-1031", en: "ABU-1031", ar: "ABU-1031", allow: shop },
  { path: "/shop/shipments/ABU-1031/edit", en: "Edit parcel", ar: "تعديل الطرد", allow: shop },
  { path: "/shop/shipments/ABU-1031/label", en: "Pickup QR code", ar: "رمز الاستلام", allow: shop },
  { path: "/shop/returns", en: "Shipments", ar: "الشحنات", allow: shop },
  { path: "/shop/payouts", en: "Payouts", ar: "مستحقاتي", allow: shop },

  { path: "/dispatch", en: "Today", ar: "اليوم", allow: dispatch },
  { path: "/dispatch?view=map", en: "Today", ar: "اليوم", allow: dispatch },
  { path: "/dispatch?driver=u-driver-1", en: "Today", ar: "اليوم", allow: dispatch },
  { path: "/dispatch/parcels", en: "Parcels", ar: "الطرود", allow: dispatch },
  { path: "/dispatch/parcels/ABU-1020", en: "Parcel ABU-1020", ar: "الطرد ABU-1020", allow: dispatch },
  { path: "/dispatch/exceptions", en: "Problems", ar: "المشاكل", allow: dispatch },
  { path: "/dispatch/import", en: "Carrier results", ar: "نتائج شركة النقل", allow: dispatch },
  { path: "/dispatch/manifest/u-driver-1", en: "Manifest", ar: "كشف الطرود", allow: dispatch },

  { path: "/driver", en: "My stops", ar: "محطاتي", allow: driver },
  { path: "/driver?view=parcels", en: "Parcels", ar: "الطرود", allow: driver },
  { path: "/driver/stops/ABU-1020", en: "Stop details", ar: "تفاصيل المحطة", allow: driver },
  { path: "/driver/stops/ABU-1020/complete", en: "Complete delivery", ar: "إتمام التسليم", allow: driver },
  { path: "/driver/shift", en: "End shift", ar: "إنهاء الوردية", allow: driver },

  { path: "/office", en: "Office", ar: "المكتب", allow: office },
  { path: "/office/money", en: "Money", ar: "المال", tab: "Overview", allow: [...finance, "Rami"] },
  { path: "/office/close", en: "Money", ar: "المال", tab: "Daily close", allow: finance },
  { path: "/office/close?new=1", en: "Record carrier transfer", ar: "تسجيل تحويل شركة النقل", allow: finance },
  { path: "/office/settlements", en: "Money", ar: "المال", tab: "Payouts", allow: finance },
  // The approver has only this one page, so it carries its own name.
  { path: "/office/settlements", en: "Payouts", ar: "الدفعات", allow: ["Maha"] },
  { path: "/office/reports", en: "Reports", ar: "التقارير", allow: ["Nour"] },
  { path: "/office/users", en: "Settings", ar: "الإعدادات", tab: "People", allow: admin },
  { path: "/office/shops", en: "Settings", ar: "الإعدادات", tab: "Shops", allow: admin },
  { path: "/office/rates", en: "Settings", ar: "الإعدادات", tab: "Rates", allow: admin },
  { path: "/office/rates?view=prices", en: "Settings", ar: "الإعدادات", tab: "Rates", allow: admin },
  { path: "/office/rates?view=service", en: "Settings", ar: "الإعدادات", tab: "Rates", allow: admin },
];

const shared = [
  { path: "/features", en: "Feature map", ar: "خريطة المزايا" },
  { path: "/messages", en: "Messages", ar: "الرسائل" },
];
const signIn = { path: "/sign-in", en: "Sign in to AbuLogi", ar: "الدخول إلى أبو لوجي" };
const signUp = { path: "/sign-up", en: "Create account", ar: "إنشاء حساب" };
const track = { path: "/track", en: "Track a parcel", ar: "تتبّع طردًا" };
/** The shop of the parcel behind buyerLink(). */
const buyerPage = { en: "Wasla Phone Accessories", ar: "وصلة لإكسسوارات الجوال" };
const denied = { en: "You don’t have access to this page", ar: "لا تملك صلاحية فتح هذه الصفحة" };
// The private page opens with how the delivery is going. Dana has accepted ABU-1023.
const buyerTitle = { en: "Pickup confirmed", ar: "تم تأكيد الاستلام" };
const labelPath = "/shop/shipments/ABU-1031/label";

async function waitForMap(page: Page) {
  const { pathname, searchParams } = new URL(page.url());
  const driverMap = pathname === "/driver" && !searchParams.has("view");
  // Today is a list until someone switches it to the map. Its panel is words only.
  const dayMap = pathname === "/dispatch" && searchParams.get("view") === "map";
  const shipmentMap = /^\/shop\/shipments\/[^/]+$/.test(pathname);
  const packageMap = pathname.startsWith("/b/");
  if (driverMap || dayMap || shipmentMap || packageMap) {
    // Navigating away mid-import cancels the MapLibre worker in WebKit.
    const name = shipmentMap ? /^(Shipment map|خريطة الشحنة)$/ :
      packageMap ? /^(Package location|موقع الطرد)$/ :
      dayMap ? /^(Day map|خريطة اليوم)$/ : /^(Driver trips|رحلات السائقين)$/;
    const map = page.getByRole("group", { name });
    await expect(map.getByText(/^(Map unavailable|الخريطة غير متاحة)$/)).toBeVisible({ timeout: 20_000 });
  }
  return driverMap || dayMap || shipmentMap || packageMap;
}

async function openWorkspace(page: Page, person: Person, lang: Language) {
  // Everyone opens the private page at the end, and that one has a map.
  await offlineTiles(page);
  const errors = watchErrors(page);
  await start(page, person, lang);
  await waitForMap(page);
  return errors;
}

function untranslated(text: string, onMap: boolean) {
  const copy = text
    .replace(/Support\s*الدعم/g, "")
    .replace(/\b(?:English|Ford Transit|Skoda Fabia|Honda PCX)\b/g, "")
    .replace(/\b(?:[a-z]+@abulogi\.example|(?:R-|RF-|TR-)?ABU-\d+|(?:INV|OFF|DEMO)-\d+)\b/g, "");
  const visible = onMap ? copy.replace(/\b(?:OpenFreeMap|OpenMapTiles|OpenStreetMap)\b/g, "") : copy;
  return [...new Set(visible.match(/[A-Za-z]+/g) ?? [])];
}

function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on("console", message => {
    if (message.type() === "error") errors.push(page.url() + " " + message.text());
  });
  page.on("pageerror", error => errors.push(page.url() + " " + error.message));
  return errors;
}

// A mobile number that is not grouped with its code, like +970 59 900 0001.
const rawPhone = /(?<![\d.]|\+(?:970|972|962) )(?:\+|00)?(?:970|972|962)?0?[57]\d ?\d{3} ?\d{4}(?!\d)/g;

async function checkPage(page: Page, lang: Language, path: string, title: string) {
  await test.step(path, async () => {
    const response = await page.goto(path);
    // Safari asks again for a page it has kept, and gets "not changed" (304).
    expect(response?.status() ?? 0, path).toBeLessThan(400);
    const blocked = title === denied[lang];
    const heading = blocked
      ? page.getByRole("main").getByRole("heading")
      : page.getByRole("heading", { level: 1 });
    await expect(heading).toHaveCount(1);
    await expect(heading).toBeVisible();
    await expect(heading).toHaveText(title);
    const onMap = !blocked && await waitForMap(page);
    const layout = await page.evaluate(async () => {
      await document.fonts.ready;
      const root = document.documentElement;
      const words = [document.body.innerText];
      for (const element of document.body.getElementsByTagName("*")) {
        if (!element.getClientRects().length) continue;
        const label = element.getAttribute("aria-label");
        if (label) words.push(label);
        if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) {
          words.push(element.placeholder);
        }
      }
      return {
        lang: root.lang, dir: root.dir,
        overflow: Math.max(root.scrollWidth, document.body.scrollWidth) - root.clientWidth,
        words: words.join("\n"),
      };
    });
    expect.soft(layout.lang, path).toBe(lang);
    expect.soft(layout.dir, path).toBe(lang === "ar" ? "rtl" : "ltr");
    expect.soft(layout.overflow, path).toBeLessThanOrEqual(0);
    expect.soft(layout.words.match(rawPhone) ?? [], path).toEqual([]);
    expect.soft(await brokenNumbers(page), path).toEqual([]);
    if (lang === "ar") {
      expect.soft(untranslated(layout.words, onMap), path).toEqual([]);
    }
  });
}

for (const lang of ["en", "ar"] as const) {
  test.describe(lang, () => {
    test.describe.configure({ timeout: 120_000 });

    test("retired shop links open Shipments", async ({ page }) => {
      await start(page, "Sameer", lang);
      for (const path of ["/shop/routes", "/shop/inventory", "/shop?tool=inventory"]) {
        await page.goto(path);
        await expect(page).toHaveURL("/shop/shipments");
        await expect(page.getByRole("heading", { level: 1 })).toHaveText(lang === "en" ? "Shipments" : "الشحنات");
      }
    });

    test("public pages and the private buyer link without an account", async ({ page, context }) => {
      await offlineTiles(page);
      const errors = watchErrors(page);
      await start(page, undefined, lang);
      for (const item of [signIn, signUp, track, ...shared]) await checkPage(page, lang, item.path, item[lang]);
      await checkPage(page, lang, "/", signIn[lang]);
      await expect(page).toHaveURL("/sign-in");

      const dispatchTab = await context.newPage();
      await start(dispatchTab, "Hala", lang);
      const path = await buyerLink(dispatchTab);
      await checkPage(page, lang, path, buyerTitle[lang]);
      await expect(page.getByText(trackingNumber)).toBeVisible();
      expect(errors).toEqual([]);
    });

    for (const person of roles) {
      test(person + " · available pages and home redirects", async ({ page, context }) => {
        const errors = await openWorkspace(page, person, lang);
        const home = new URL(page.url()).pathname;
        const title = routes.find(item => item.path === home && item.allow.includes(person))![lang];
        for (const path of ["/", "/sign-in"]) {
          await checkPage(page, lang, path, title);
          await expect(page).toHaveURL(home);
        }
        for (const item of [...shared, ...routes.filter(route => route.allow.includes(person))]) {
          await checkPage(page, lang, item.path, item[lang]);
          // The admin has one money page, so there is no tab bar on it.
          const alone = person === "Rami" && item.path === "/office/money";
          if ("tab" in item && typeof item.tab === "string" && lang === "en" && !alone) {
            await expect(page.getByRole("main").getByRole("link", { name: item.tab, exact: true })).toHaveAttribute("aria-current", "page");
          }
        }
        const dispatchTab = await context.newPage();
        await start(dispatchTab, "Hala", lang);
        await checkPage(page, lang, await buyerLink(dispatchTab), buyerTitle[lang]);
        expect(errors).toEqual([]);
      });

      test(person + " · all other workspace routes deny access", async ({ page }) => {
        const errors = await openWorkspace(page, person, lang);
        for (const item of routes.filter(route => !routes.some(r => r.path === route.path && r.allow.includes(person)))) {
          await checkPage(page, lang, item.path, denied[lang]);
        }
        expect(errors).toEqual([]);
      });
    }
  });
}

for (const lang of ["en", "ar"] as const) {
  test(lang + " · a pickup code keeps buyer details off the phone screen", async ({ page }) => {
    await start(page, "Sameer", lang);
    await page.goto(labelPath);
    await expect(page.getByText("ABU-1031", { exact: true })).toBeVisible();
    const main = page.getByRole("main");
    const name = lang === "en" ? "Parcel QR code" : "رمز الطرد";
    await expect(main.getByRole("img", { name })).toBeVisible();
    await expect(main).toContainText(lang === "en" ? "Show this code to the assigned driver" : "اعرض هذا الرمز للسائق");
    await expect(main).not.toContainText(/Kareem|كريم|Buyer|المستلم|Landmark|أقرب معلم|₪/);
    await expect(main.getByRole("button", { name: /Print|طباعة/ })).toHaveCount(0);
  });
}

test("a batch shows one merchant QR at a time and skips foreign or duplicate IDs", async ({ page }) => {
  await start(page, "Sameer");
  await page.goto(labelPath + "?ids=ABU-1031,ABU-1032,ABU-1025,ABU-1031");
  const main = page.getByRole("main");
  const code = main.getByRole("img", { name: "Parcel QR code" });
  await expect(code).toHaveCount(1);
  const first = await code.locator("path").getAttribute("d");
  await expect(main).toContainText("1 of 2");
  await main.getByRole("button", { name: "Next", exact: true }).click();
  await expect(main).toContainText("ABU-1025");
  await expect(main).toContainText("2 of 2");
  await expect(code).toHaveCount(1);
  await expect(code.locator("path")).not.toHaveAttribute("d", first!);
  await main.getByRole("button", { name: "Previous" }).click();
  await expect(main).toContainText("ABU-1031");
  await expect(code.locator("path")).toHaveAttribute("d", first!);
});
