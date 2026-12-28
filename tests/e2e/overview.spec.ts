import { expect, test } from "@playwright/test";
import { start } from "./helpers";

test("merchant mascot opens support from the sidebar or More", async ({ page }) => {
  await start(page, "Sameer", "en");
  for (const ar of [false, true]) {
    const more = page.getByRole("button", { name: ar ? "المزيد" : "More", exact: true });
    const mobile = await more.isVisible();
    if (mobile) await more.locator("svg").click();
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
    if (!mobile) {
      const box = await card.boundingBox();
      expect(box!.y + box!.height).toBeGreaterThan(page.viewportSize()!.height - 48);
    }
    await card.click();
    const help = page.getByRole("dialog", { name: ar ? "خدمة العملاء" : "Customer support" });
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
    if (mobile) await page.keyboard.press("Escape");
    if (!ar) await page.getByRole("button", { name: "العربية", exact: true }).click();
  }
});

test("merchant header controls stay together and work in both languages", async ({ page }) => {
  test.setTimeout(60000);
  const phone = (page.viewportSize()?.width ?? 1024) < 600;
  await page.setViewportSize({ width: phone ? 360 : 1024, height: 800 });
  await start(page, "Sameer", "en");
  const tools = page.locator(".ui-brand-tools:visible");
  const buttons = tools.getByRole("button");
  await expect(buttons).toHaveCount(5);
  for (const ar of [false, true]) {
    const labels = ar ? ["بحث", "الإعدادات", "الرسائل", "سمير", "English"]
      : ["Search", "Settings", "Messages", "Sameer", "العربية"];
    for (const [index, name] of labels.entries()) await expect(buttons.nth(index)).toHaveAccessibleName(name);
    expect(await tools.evaluate(el => {
      const brand = el.parentElement!;
      const logo = brand.querySelector(".ui-lockup")!.getBoundingClientRect();
      const rect = el.getBoundingClientRect();
      return rect.right <= window.innerWidth && rect.top < logo.bottom && logo.right <= rect.left;
    })).toBe(true);
    const boxes = await buttons.evaluateAll(items => items.map(item => item.getBoundingClientRect()));
    for (let i = 1; i < boxes.length; i++) expect(boxes[i - 1].right).toBeLessThanOrEqual(boxes[i].left);
    await buttons.nth(1).click();
    await expect(page.getByRole("menuitemcheckbox")).toHaveCount(3);
    await page.getByRole("menuitemcheckbox").first().click();
    await buttons.nth(3).click();
    await expect(page.getByRole("menuitem").first()).toBeVisible();
    await page.keyboard.press("Escape");
    await buttons.first().click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.keyboard.press("Escape");
    if (!phone) {
      await buttons.nth(2).hover();
      await expect(tools.getByRole("link", { name: ar ? "خدمة العملاء" : "Customer support" })).toBeVisible();
    }
    await buttons.nth(2).click();
    await expect(page).toHaveURL("/messages?chat=inbox");
    await page.getByRole("main").getByRole("link", { name: ar ? "خدمة العملاء" : "Customer support" }).click();
    await expect(page).toHaveURL("/messages?chat=support");
    await expect(page.getByRole("textbox", { name: ar ? "اكتب رسالة" : "Write a message" })).toBeVisible();
    await page.goto("/shop/shipments");
    await buttons.last().click();
    await expect(page.locator("html")).toHaveAttribute("lang", ar ? "en" : "ar");
    await expect(page).toHaveURL("/shop/shipments");
  }
});

for (const lang of ["en", "ar"] as const) {
  test(lang + " merchant header links", async ({ page }) => {
    test.setTimeout(90000);
    if ((page.viewportSize()?.width ?? 1024) < 600) await page.setViewportSize({ width: 360, height: 800 });
    await start(page, "Sameer", lang);
    const nav = page.locator(".ui-brand-nav:visible");
    const links = nav.getByRole("link");
    await expect(links).toHaveText(lang === "en"
      ? ["Overview", "Shipping", "Services", "Tracking", "Payment"]
      : ["نظرة عامة", "الشحن", "الخدمات", "التتبع", "الدفع"]);
    await page.evaluate(() => document.fonts.ready);
    expect(await nav.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    for (const [i, path] of ["/shop", "/shop/new", "/shop/services", "/shop/shipments", "/shop/payouts"].entries()) {
      await links.nth(i).click();
      await expect(page).toHaveURL(path);
      await expect(links.nth(i)).toHaveAttribute("aria-current", "page");
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    }
  });

  test(lang + " merchant sidebar and More open the shop tools", async ({ page }) => {
    test.setTimeout(90000);
    await start(page, "Sameer", lang);
    for (const [path, en, ar] of [
      ["routes", "Routes", "المسارات"], ["customers", "Customers", "العملاء"],
      ["inventory", "Inventory", "المخزون"], ["reports", "Reports", "التقارير"],
    ]) {
      const more = page.getByRole("button", { name: lang === "en" ? "More" : "المزيد", exact: true });
      if (await page.evaluate(() => matchMedia("(width < 64rem)").matches)) {
        // The local development badge can cover the label in RTL.
        await more.locator("svg").click();
      }
      const name = lang === "en" ? en : ar;
      await page.getByRole("link", { name, exact: true }).click();
      await expect(page).toHaveURL("/shop/" + path);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);
      const main = page.getByRole("main");
      if (path === "routes" || path === "customers") {
        await main.locator("summary").first().click();
        const parcel = main.getByRole("link", { name: /^ABU-/ }).first();
        await expect(parcel).toBeVisible();
        await parcel.click();
        await expect(page).toHaveURL(/\/shop\/shipments\/ABU-/);
        await page.goto("/shop");
      } else {
        await expect(main.getByRole("button").first()).toBeVisible();
      }
    }
    const overview = page.getByRole("link", { name: lang === "en" ? "Overview" : "نظرة عامة", exact: true });
    await overview.click();
    await expect(page).toHaveURL("/shop");
    await expect(overview).toHaveAttribute("aria-current", "page");
    const operations = lang === "en" ? "Operations" : "العمليات";
    await expect(page.getByRole("link", { name: operations, exact: true })).toHaveAttribute("aria-current", "page");
    await expect(page.locator(".ui-metrics")).toBeVisible();
  });

  test(lang + " merchant overview opens scoped lists and parcel details", async ({ page }) => {
    await start(page, "Sameer", lang);
    const main = page.getByRole("main");
    await expect(main.getByRole("heading", { level: 1 })).toHaveText(lang === "en" ? "Operations" : "العمليات");
    const links = main.locator(".ui-metrics a");
    await expect(links).toHaveCount(5);
    for (const [i, path] of ["shipments?filter=waiting", "shipments?filter=moving",
      "shipments?filter=problem", "returns", "payouts"].entries()) {
      await links.nth(i).click();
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
