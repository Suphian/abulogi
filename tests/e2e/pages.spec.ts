import { expect, test, type Page } from "@playwright/test";
import { buyerLink, start, type Language, type Person } from "./helpers";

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
  { path: "/shop", en: "Shipments", ar: "الشحنات", allow: shop },
  { path: "/shop/new", en: "New parcel", ar: "طرد جديد", allow: shop },
  { path: "/shop/shipments", en: "Shipments", ar: "الشحنات", allow: shop },
  { path: "/shop/shipments/ABU-1031", en: "ABU-1031", ar: "ABU-1031", allow: shop },
  { path: "/shop/shipments/ABU-1031/edit", en: "Edit parcel", ar: "تعديل الطرد", allow: shop },
  { path: "/shop/shipments/ABU-1031/label", en: "Parcel label", ar: "ملصق الطرد", allow: shop },
  { path: "/shop/returns", en: "Shipments", ar: "الشحنات", allow: shop },
  { path: "/shop/payouts", en: "Payouts", ar: "مستحقاتي", allow: shop },

  { path: "/dispatch", en: "Today", ar: "اليوم", allow: dispatch },
  { path: "/dispatch?view=hub", en: "Today", ar: "اليوم", allow: dispatch },
  { path: "/dispatch?view=map", en: "Today", ar: "اليوم", allow: dispatch },
  { path: "/dispatch?driver=u-driver-1", en: "Today", ar: "اليوم", allow: dispatch },
  { path: "/dispatch/pickups", en: "Pickups", ar: "الاستلام", allow: dispatch },
  { path: "/dispatch/parcels", en: "Parcels", ar: "الطرود", allow: dispatch },
  { path: "/dispatch/parcels/ABU-1020", en: "ABU-1020", ar: "ABU-1020", allow: dispatch },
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
const denied = { en: "You don’t have access to this page", ar: "لا تملك صلاحية فتح هذه الصفحة" };
const labelPath = "/shop/shipments/ABU-1031/label";

// WebKit on Windows cannot verify the public tile server's certificate.
// Give MapLibre empty vector tiles so the app can draw its own route fallback.
// Keep console and page errors unfiltered, including errors from the map.
async function offlineTiles(page: Page) {
  await page.route("https://tiles.openfreemap.org/**", route => {
    const headers = { "Access-Control-Allow-Origin": "*" };
    if (new URL(route.request().url()).pathname === "/planet") {
      return route.fulfill({ headers, json: {
        tilejson: "3.0.0", tiles: ["https://tiles.openfreemap.org/test/{z}/{x}/{y}.pbf"],
      } });
    }
    return route.fulfill({ headers, contentType: "application/x-protobuf", body: Buffer.alloc(0) });
  });
}

async function waitForMap(page: Page) {
  const { pathname, searchParams } = new URL(page.url());
  const driverMap = pathname === "/driver" && !searchParams.has("view");
  // The hub list has no map beside it until someone picks a parcel or a driver.
  const boardMap = pathname === "/dispatch" && searchParams.get("view") !== "hub" && ((page.viewportSize()?.width ?? 0) >= 1024 ||
    searchParams.has("driver") || searchParams.get("view") === "map");
  if (driverMap || boardMap) {
    // Navigating away mid-import cancels the MapLibre worker in WebKit.
    const map = page.getByRole("group", { name: /^(Driver routes|مسارات السائقين)$/ });
    await expect(map.getByText(/^(Map unavailable|الخريطة غير متاحة)$/)).toBeVisible({ timeout: 20_000 });
  }
}

async function openWorkspace(page: Page, person: Person, lang: Language) {
  if (driver.includes(person) || dispatch.includes(person)) await offlineTiles(page);
  const errors = watchErrors(page);
  await start(page, person, lang);
  await waitForMap(page);
  return errors;
}

function untranslated(text: string, path: string) {
  // Keep exceptions specific to sample names, units and identifiers. Carrier
  // column names and enum codes must match the machine-readable CSV format.
  let copy = text
    .replace(/\b(?:AbuLogi|English|Karam|Dana|Demo Bank|Ford Transit|Skoda Fabia|Khutwa Shoes|Hebron|Ras al-Jura)\b/g, "")
    .replace(/\b(?:OpenFreeMap|OpenMapTiles|OpenStreetMap|MapLibre|CSV|km|kg|m)\b/g, "")
    .replace(/\b(?:[a-z]+@abulogi\.example|(?:R-|RF-|TR-)?ABU-\d+|(?:INV|OFF|DEMO)-\d+)\b/g, "")
    .replace(/\bu-(?:shop-(?:shoes|phones|home)|driver-[12]|finance|dispatch|approver|owner|admin)\b/g, "");
  if (path === "/dispatch/import") {
    copy = copy.replace(/\b(?:parcelId|outcome|amount|receiptNumber|method|at|signedBy|reason|delivered|failed|returned|cash|electronic|no_answer)\b/g, "")
      .replace(/\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ/g, "");
  }
  return [...new Set(copy.match(/[A-Za-z]+/g) ?? [])];
}

function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on("console", message => {
    if (message.type() === "error") errors.push(page.url() + " " + message.text());
  });
  page.on("pageerror", error => errors.push(page.url() + " " + error.message));
  return errors;
}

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
    if (!blocked) await waitForMap(page);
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
    if (lang === "ar") {
      const words = untranslated(layout.words, path);
      // The known words are tested separately. Additional leaks still fail here.
      const known = path === labelPath ? ["Buyer", "Landmark", "Size", "Small", "Collect"] : [];
      expect.soft(words.filter(word => !known.includes(word)), path).toEqual([]);
    }
  });
}

for (const lang of ["en", "ar"] as const) {
  test.describe(lang, () => {
    test.describe.configure({ timeout: 120_000 });

    test("public pages and the private buyer link without an account", async ({ page, context }) => {
      const errors = watchErrors(page);
      await start(page, undefined, lang);
      for (const item of [signIn, ...shared]) await checkPage(page, lang, item.path, item[lang]);
      await checkPage(page, lang, "/", signIn[lang]);
      await expect(page).toHaveURL("/sign-in");

      const dispatchTab = await context.newPage();
      await start(dispatchTab, "Hala", lang);
      const path = await buyerLink(dispatchTab);
      await checkPage(page, lang, path, "بطارية متنقلة");
      await expect(page.getByText("ABU-1023", { exact: true })).toBeVisible();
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
        await checkPage(page, lang, await buyerLink(dispatchTab), "بطارية متنقلة");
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

// A label is read by people who may know only one of the two languages.
for (const lang of ["en", "ar"] as const) {
  test(lang + " · the parcel label prints in both languages", async ({ page }) => {
    await start(page, "Sameer", lang);
    await page.goto(labelPath);
    await expect(page.getByText("ABU-1031", { exact: true })).toBeVisible();
    const label = page.getByRole("main");
    for (const word of ["Buyer", "المستلم", "Landmark", "Size"]) await expect(label).toContainText(word);
  });
}
