import { expect, test } from "@playwright/test";
import { start } from "./helpers";

const app = { en: "Abu Logi", ar: "أبو لوجي" };

for (const lang of ["en", "ar"] as const) {
  for (const [person, inner, home] of [
    ["Sameer", "/shop/shipments", "/shop"],
    ["Hala", "/dispatch/parcels", "/dispatch"],
  ] as const) {
    test(`${lang} logo takes ${person} home`, async ({ page }) => {
      // The merchant's phone header is the tightest place the logo has to fit.
      if ((page.viewportSize()?.width ?? 1024) < 600) await page.setViewportSize({ width: 360, height: 800 });
      await start(page, person, lang);
      for (const from of [inner, "/messages"]) {
        await page.goto(from);
        const logo = page.getByRole("link", { name: app[lang], exact: true });
        await expect(logo).toHaveCount(1);
        expect((await logo.boundingBox())!.height).toBeGreaterThanOrEqual(44);
        await logo.click();
        await expect(page).toHaveURL(home);
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      }
    });
  }

  test(`${lang} logo takes a guest to sign in`, async ({ page }) => {
    await start(page, undefined, lang);
    const logo = page.getByRole("link", { name: app[lang], exact: true });
    await expect(page.getByRole("img", { name: app[lang], exact: true })).toBeVisible();
    await expect(logo).toHaveCount(0);
    await page.goto("/features");
    await logo.click();
    await expect(page).toHaveURL("/sign-in");
  });
}
