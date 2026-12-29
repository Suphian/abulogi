import { expect, test } from "@playwright/test";
import { start } from "./helpers";

for (const lang of ["en", "ar"] as const) {
  test(lang + " merchant can find a customer, call and open their shipment history", async ({ page }) => {
    const ar = lang === "ar";
    await start(page, "Sameer", lang);
    await page.goto("/shop/customers");
    const main = page.getByRole("main");
    const search = main.getByRole("searchbox");
    await search.fill("ABU-1002"); // Another shop
    await expect(main.locator("summary")).toHaveCount(0);
    await main.getByRole("button", { name: ar ? "مسح الفلاتر" : "Clear filters" }).click();
    await main.getByRole("button", { name: ar ? /^شحنات جارية/ : /^Active/ }).click();
    await search.fill(ar ? "٠٥٦٩٠٠٠١٢٠" : "+970 569 000 120");
    const row = main.locator("summary");
    await expect(row).toHaveCount(1);
    await expect(row).toContainText(ar ? "جمال" : "Jamal");
    await expect(row).toContainText(ar ? "تفوح" : "Taffuh");
    await expect(row.locator("time")).toBeVisible();
    await expect(main.getByRole("link", { name: ar ? /اتصال.*جمال/ : /Call.*Jamal/ }))
      .toHaveAttribute("href", "tel:0569000120");
    await main.getByRole("button", { name: ar ? /^متكررون/ : /^Repeat/ }).click();
    await expect(row).toHaveCount(0);
    await main.getByRole("button", { name: ar ? /^الكل/ : /^All/ }).click();
    await search.fill("INV-220");
    await row.press("Enter");
    const shipment = main.getByRole("link", { name: "ABU-1020" });
    await expect(shipment).toHaveAccessibleDescription(/₪230/);
    await shipment.click();
    await expect(page).toHaveURL("/shop/shipments/ABU-1020");
  });
}
