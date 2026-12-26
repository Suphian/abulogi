import { expect, test } from "@playwright/test";

const pages = [
  { locale: "en-US", lang: "en", dir: "ltr", title: "Sign in to AbuLogi" },
  { locale: "ar", lang: "ar", dir: "rtl", title: "الدخول إلى أبو لوجي" },
];

for (const { locale, lang, dir, title } of pages) {
  test.describe(locale, () => {
    test.use({ locale });

    test("the sign-in page loads without errors", async ({ page }) => {
      const errors: string[] = [];
      page.on("console", message => { if (message.type() === "error") errors.push(message.text()); });
      page.on("pageerror", error => errors.push(error.message));

      await page.goto("/sign-in", { waitUntil: "networkidle" });

      await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
      await expect(page.locator("html")).toHaveAttribute("lang", lang);
      await expect(page.locator("html")).toHaveAttribute("dir", dir);
      expect(errors).toEqual([]);
    });
  });
}

test.describe("looking around", () => {
  test.use({ locale: "en-US" });

  test("choosing Hala opens dispatch", async ({ page }) => {
    await page.goto("/sign-in");
    await expect(page.getByRole("heading", { name: "Explore the prototype" })).toBeVisible();
    await page.getByRole("button", { name: "Internal staff" }).click();
    await page.getByRole("button", { name: /^Hala\b/ }).click();
    await expect(page).toHaveURL(/\/dispatch$/);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  });
});
