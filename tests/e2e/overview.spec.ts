import { expect, test } from "@playwright/test";
import { chooseLanguage, openPhoneMenu, start } from "./helpers";

test("merchant can reach support from the desktop sidebar or phone menu", async ({ page, isMobile }) => {
  await start(page, "Sameer", "en");
  for (const ar of [false, true]) {
    const support = ar ? "خدمة العملاء" : "Customer support";
    if (isMobile) {
      const menu = await openPhoneMenu(page);
      await expect(menu.locator(".ui-route-divider, .ui-support-card")).toHaveCount(0);
      await menu.getByRole("button", { name: support }).click();
    } else {
      const card = page.getByRole("button", { name: /Support\s*الدعم/ });
      await expect(card).toBeVisible();
      const divider = page.locator(".ui-route-divider:visible");
      await expect(divider).toBeVisible();
      const band = await divider.boundingBox();
      const button = await card.boundingBox();
      expect(band!.x).toBe(button!.x);
      expect(band!.width).toBe(button!.width);
      expect(band!.y + band!.height).toBeLessThan(button!.y);
      await expect.poll(() => card.locator("img").evaluate(img => (img as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
      expect(button!.y + button!.height).toBeGreaterThan(page.viewportSize()!.height - 48);
      await card.click();
    }
    const help = page.getByRole("dialog", { name: support });
    const portrait = help.locator('img[src*="abu-logi-support"]');
    await expect(portrait).toBeVisible();
    await expect.poll(() => portrait.evaluate(img => (img as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
    const panel = (await help.boundingBox())!;
    const photo = (await portrait.boundingBox())!;
    const viewport = page.viewportSize()!;
    expect(Math.abs(panel.x * 2 + panel.width - viewport.width)).toBeLessThan(3);
    expect(Math.abs(panel.y * 2 + panel.height - viewport.height)).toBeLessThan(3);
    expect(Math.abs(photo.width - photo.height)).toBeLessThan(1);
    expect(photo.width).toBeGreaterThan(180);
    if (viewport.width >= 720) expect(Math.abs(photo.height - panel.height)).toBeLessThan(4);
    const phone = await help.locator('a[href^="tel:"]').getAttribute("href");
    await expect(help.locator('a[href^="sms:"]')).toHaveAttribute("href", phone!.replace("tel:", "sms:"));
    await expect(help.locator('a[href^="mailto:"]')).toBeVisible();
    await expect(help.locator('a[href="/messages?chat=support"]')).toBeVisible();
    await expect(help.locator('a[href="/shop/shipments"]')).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(help).toBeHidden();
    if (isMobile) await page.keyboard.press("Escape");
    if (!ar) await chooseLanguage(page, "ar");
  }
});

for (const role of ["driver", "merchant"])
test(role + " pages have one centered header title above the content", async ({ page, isMobile }) => {
  test.setTimeout(120000);
  await page.setViewportSize({ width: isMobile ? 360 : 1440, height: 850 });
  const driver = role === "driver";
  await start(page, driver ? "Karam" : "Sameer");
  for (const lang of ["en", "ar"] as const) {
    if (lang === "ar") await chooseLanguage(page, lang);
    for (const [suffix, en, ar] of driver ? [
      ["?view=overview", "Overview", "نظرة عامة"],
      ["?view=available", "Paths to Opportunity", "دروب الرزق"],
      ["", "Deliveries", "التوصيلات"],
      ["?view=parcels", "Parcels", "الطرود"],
      ["/shift", "End shift", "إنهاء الوردية"],
    ] : [
      ["", "Overview", "نظرة عامة"],
      ["/shipments", "Shipments", "الشحنات"],
      ["/returns", "Shipments", "الشحنات"],
      ["/new", "New parcel", "طرد جديد"],
      ["/customers", "Customers", "العملاء"],
      ["/services", "Services", "الخدمات"],
      ["/reports", "Sales reports", "تقارير المبيعات"],
      ["/payouts", "Payouts", "مستحقاتي"],
      ["/settings", "Shop settings", "إعدادات المتجر"],
    ]) {
      await page.goto((driver ? "/driver" : "/shop") + suffix);
      const title = page.getByRole("heading", { level: 1 });
      await expect(title).toHaveText(lang === "en" ? en : ar);
      await expect(page.getByRole("banner").getByRole("heading")).toBeVisible();
      await page.evaluate(() => document.fonts.ready.then(() => true));
      const box = (await title.boundingBox())!;
      const header = (await page.getByRole("banner").boundingBox())!;
      expect(Math.abs(box.x + box.width / 2 - header.x - header.width / 2)).toBeLessThan(2);
      for (const group of [".ui-profile-brand", isMobile ? ".ui-phone-tools" : ".ui-brand-tools"]) {
        const tools = (await page.getByRole("banner").locator(group).boundingBox())!;
        expect(tools.y + tools.height <= box.y || tools.x + tools.width <= box.x || tools.x >= box.x + box.width).toBe(true);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    }
  }
});

for (const role of ["merchant", "driver"])
test(role + " header controls stay together and work in both languages", async ({ page }) => {
  test.setTimeout(60000);
  const driver = role === "driver";
  const phone = (page.viewportSize()?.width ?? 1024) < 600;
  await page.setViewportSize({ width: phone ? 360 : 1024, height: 800 });
  const person = driver ? "Karam" : "Sameer";
  const destination = driver ? "/driver/shift" : "/shop/shipments";
  await start(page, person, "en");
  const tools = page.locator(phone ? ".ui-phone-tools" : ".ui-brand-tools:visible");
  const buttons = tools.getByRole("button");
  await expect(buttons).toHaveCount(2);
  const shortcuts = page.locator(".ui-sidebar-tools");
  const icons = shortcuts.getByRole("button");
  for (const ar of [false, true]) {
    const name = ar ? (driver ? "كرم" : "سمير") : person;
    if (driver) {
      await page.goto(destination);
      await page.locator(".ui-home-link:visible").click();
      await expect(page).toHaveURL("/driver");
      const overview = page.getByRole("link", { name: ar ? "نظرة عامة" : "Overview", exact: true });
      // The local Next.js badge covers the lower corner of the first phone tab.
      await overview.click(phone ? { position: { x: 60, y: 10 } } : {});
      await expect(page).toHaveURL("/driver?view=overview");
      await expect(page.getByRole("main")).toContainText(ar ? "أجرتك اليوم" : "Earned today");
      await expect(page.getByRole("main")).toContainText(ar ? "النقد معك" : "Cash in hand");
      const title = page.getByRole("heading", { level: 1, name: ar ? "نظرة عامة" : "Overview" });
      const alerts = page.getByRole("switch", { name: ar ? "الإشعارات" : "Notifications" });
      await expect(title).toBeVisible();
      await expect(alerts).toBeVisible();
      const heading = (await title.boundingBox())!;
      const headerBox = (await page.getByRole("banner").boundingBox())!;
      expect(Math.abs(heading.x + heading.width / 2 - headerBox.x - headerBox.width / 2)).toBeLessThan(2);
      await expect(page.getByRole("main").getByRole("heading", { level: 1 })).toHaveCount(0);
      await expect(page.getByRole("banner").getByRole("heading", { level: 1 })).toBeVisible();
      await expect(page.getByRole("banner").getByRole("switch")).toHaveCount(1);
      const offers = ar ? "دروب الرزق" : "Paths to Opportunity";
      await page.getByRole("link", { name: offers, exact: true }).click();
      await expect(page).toHaveURL("/driver?view=available");
      await expect(page.getByRole("heading", { name: offers, exact: true })).toBeVisible();
    }
    const labels = phone ? (ar ? ["بحث", "القائمة"] : ["Search", "Menu"])
      : [name, ar ? "English" : "العربية"];
    for (const [index, name] of labels.entries()) await expect(buttons.nth(index)).toHaveAccessibleName(name);
    expect(await tools.evaluate(el => {
      const brand = el.parentElement!;
      const logo = brand.querySelector(".ui-lockup")!.getBoundingClientRect();
      const rect = el.getBoundingClientRect();
      const separate = getComputedStyle(el).direction === "rtl" ? rect.right <= logo.left : logo.right <= rect.left;
      return rect.left >= 0 && rect.right <= window.innerWidth && rect.top < logo.bottom && separate;
    })).toBe(true);
    const boxes = await buttons.evaluateAll(items => items.map(item => item.getBoundingClientRect()));
    boxes.sort((a, b) => a.left - b.left);
    for (let i = 1; i < boxes.length; i++) expect(boxes[i - 1].right).toBeLessThanOrEqual(boxes[i].left);
    if (phone) {
      for (const box of boxes) expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
      const menu = await openPhoneMenu(page);
      await menu.getByRole("button", { name }).click();
      await expect(menu.getByRole("menuitem", { name: ar ? "تبديل المستخدم" : "Switch person" })).toBeVisible();
    } else {
      const labels = ar ? ["الرسائل", "الإعدادات", "بحث"] : ["Messages", "Settings", "Search"];
      await expect(icons).toHaveCount(3);
      for (const [i, label] of labels.entries()) await expect(icons.nth(i)).toHaveAccessibleName(label);
      const support = (await page.locator(".ui-support-card").boundingBox())!;
      const row = await icons.evaluateAll(items => items.map(item => item.getBoundingClientRect()));
      expect(row[0].top).toBeGreaterThan(support.y + support.height);
      expect(row.every((r, i) => r.top === row[0].top && (!i || r.left >= row[i - 1].right))).toBe(true);
      await icons.nth(1).click();
    }
    await expect(page.getByRole("menuitemcheckbox")).toHaveCount(3);
    if (driver) await expect(page.getByRole("menuitem", { name: /Shop settings|إعدادات المتجر/ })).toHaveCount(0);
    await page.getByRole("menuitemcheckbox").first().click();
    if (!phone) {
      await buttons.first().click();
      await expect(page.getByRole("menuitem").first()).toBeVisible();
    }
    await page.keyboard.press("Escape");
    await (phone ? buttons.first() : icons.nth(2)).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.keyboard.press("Escape");
    if (phone) {
      const menu = await openPhoneMenu(page);
      await menu.getByRole("link", { name: ar ? "الرسائل" : "Messages" }).click();
    } else {
      await icons.first().hover();
      await expect(shortcuts.getByRole("link", { name: ar ? "خدمة العملاء" : "Customer support" })).toBeVisible();
      await icons.first().click();
    }
    await expect(page).toHaveURL("/messages?chat=inbox");
    await expect(page).toHaveTitle(driver ? (ar ? "أبو لوجي السائق" : "AbuLogi Driver") : (ar ? "أبو لوجي التاجر" : "AbuLogi Merchant"));
    await page.getByRole("main").getByRole("link", { name: ar ? "خدمة العملاء" : "Customer support" }).click();
    await expect(page).toHaveURL("/messages?chat=support");
    await expect(page.getByRole("textbox", { name: ar ? "اكتب رسالة" : "Write a message" })).toBeVisible();
    await page.goto(destination);
    await chooseLanguage(page, ar ? "en" : "ar");
    await expect(page.locator("html")).toHaveAttribute("lang", ar ? "en" : "ar");
    await expect(page).toHaveURL(destination);
  }
});

for (const lang of ["en", "ar"] as const) {
  test(lang + " merchant navigation appears once, outside the header", async ({ page }) => {
    if ((page.viewportSize()?.width ?? 1024) < 600) await page.setViewportSize({ width: 360, height: 800 });
    await start(page, "Sameer", lang);
    await expect(page.locator(".ui-brand-header nav, .ui-phone-brand nav")).toHaveCount(0);
    const header = page.locator(".ui-brand-header:visible, .ui-phone-brand:visible");
    const phone = await page.locator(".ui-bottom").isVisible();
    await expect(header.getByRole("button")).toHaveCount(phone ? 2 : 5);
    await expect(header.locator(".ui-profile-brand")).toHaveText(lang === "en" ? "Merchant" : "التاجر");
    await expect(page).toHaveTitle(lang === "en" ? "AbuLogi Merchant" : "أبو لوجي التاجر");
    await page.evaluate(() => document.fonts.ready);
    expect(await header.evaluate(el => el.scrollWidth <= el.clientWidth && el.clientHeight < 90)).toBe(true);
    const nav = page.locator(".ui-sidebar nav:visible, .ui-bottom:visible");
    const paths = ["/shop/shipments", phone ? "/shop/new" : "/shop/payouts", "/shop"];
    if (!phone) await expect(nav.locator('a[href="/shop/new"]')).toHaveCount(0);
    for (const path of paths) {
      const link = nav.locator(`a[href="${path}"]`);
      // On small screens the development badge may cover the label.
      await link.locator("svg").click();
      await expect(page).toHaveURL(path);
      await expect(link).toHaveAttribute("aria-current", "page");
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    }
    if (phone) {
      await expect(nav.getByRole("link")).toHaveCount(3);
      const menu = await openPhoneMenu(page);
      await menu.locator('a[href="/shop/payouts"]').click();
      await expect(page).toHaveURL("/shop/payouts");
      await expect(menu).toBeHidden();
    }
  });

  test(lang + " merchant sidebar and phone menu open the shop tools", async ({ page, isMobile }) => {
    test.setTimeout(90000);
    await start(page, "Sameer", lang);
    for (const [path, en, ar] of [
      ["customers", "Customers", "العملاء"],
      ["services", "Services", "الخدمات"],
      ["reports", "Sales reports", "تقارير المبيعات"],
    ]) {
      const navigation = isMobile ? await openPhoneMenu(page) : page.locator(".ui-sidebar nav");
      await expect(page.locator('a[href="/shop/routes"], a[href="/shop/inventory"]')).toHaveCount(0);
      const name = lang === "en" ? en : ar;
      await navigation.getByRole("link", { name, exact: true }).click();
      await expect(page).toHaveURL("/shop/" + path);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);
      const main = page.getByRole("main");
      if (path === "customers") {
        await main.locator("summary").first().click();
        const parcel = main.getByRole("link", { name: /^ABU-/ }).first();
        await expect(parcel).toBeVisible();
        await parcel.click();
        await expect(page).toHaveURL(/\/shop\/shipments\/ABU-/);
        await page.goto("/shop");
      } else if (path === "services") {
        await expect(main.getByRole("link")).toHaveCount(3);
      } else if (path === "reports") {
        await expect(main).toContainText(lang === "en" ? "You get" : "لك");
        const viewPayouts = main.getByRole("link", { name: lang === "en" ? "View payouts" : "عرض المستحقات" });
        await viewPayouts.click();
        await expect(page).toHaveURL("/shop/payouts");
        await expect(page.getByRole("banner").getByRole("heading", { level: 1 })).toHaveText(lang === "en" ? "Payouts" : "مستحقاتي");
      }
    }
    const overview = page.getByRole("link", { name: lang === "en" ? "Overview" : "نظرة عامة", exact: true });
    await overview.locator("svg").click();
    await expect(page).toHaveURL("/shop");
    await expect(overview).toHaveAttribute("aria-current", "page");
    await expect(page.locator(".ui-overview")).toBeVisible();
  });

  test(lang + " merchant overview opens scoped lists and parcel details", async ({ page, isMobile }) => {
    if (isMobile) await page.setViewportSize({ width: 360, height: 740 });
    await start(page, "Sameer", lang);
    const main = page.getByRole("main");
    await expect(page.getByRole("banner").getByRole("heading", { level: 1 })).toHaveText(lang === "en" ? "Overview" : "نظرة عامة");
    if (isMobile) {
      await expect(main.locator(".ui-metrics, .ui-summary")).toHaveCount(0);
      await expect(main.locator(".ui-overview section").first().locator("h2")).toContainText(
        lang === "en" ? "Needs attention" : "بحاجة لمتابعة");
      expect(await main.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    } else await expect(main.locator(".ui-metrics a")).toHaveCount(5);
    for (const path of ["shipments?filter=waiting", "shipments?filter=moving",
      "shipments?filter=problem", "returns", "payouts"]) {
      await main.locator(`a[href="/shop/${path}"]`).first().click();
      await expect(page).toHaveURL("/shop/" + path);
      await page.goto("/shop");
    }
    const parcel = main.locator(".ui-summary-item").first();
    const href = await parcel.getAttribute("href");
    expect(href).toMatch(/^\/shop\/shipments\/ABU-/);
    await parcel.click();
    await expect(page).toHaveURL(href!);
  });
}

test("rows that need attention sit evenly on a laptop", async ({ page, isMobile }) => {
  test.skip(isMobile, "phones have their own list");
  await start(page, "Sameer", "en");
  const rows = page.locator(".ui-summary-item");
  await expect(rows).toHaveCount(3);
  const tops = await rows.evaluateAll(items => items.map(item => item.getBoundingClientRect().top));
  expect(Math.abs((tops[2] - tops[1]) - (tops[1] - tops[0]))).toBeLessThan(2);
});
