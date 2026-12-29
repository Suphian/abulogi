import { expect, test, type Page } from "@playwright/test";
import { button, buyerLink, offlineTiles, start, stop } from "./helpers";

async function code(page: Page) {
  await button(page, "Call").click();
  const dialog = page.getByRole("dialog", { name: /^Call / });
  const code = dialog.getByText(/^\d{5} \d{5}$/);
  await expect(code).toBeVisible();
  const digits = (await code.innerText()).replace(/\s/g, "");
  await page.emulateMedia({ media: "print" });
  await expect(code).toBeHidden();
  await page.emulateMedia({ media: "screen" });
  await button(dialog, "Close").click();
  return digits;
}

test("only the customer and assigned driver see their own codes, including in a signed-in tab", async ({ page, context }) => {
  test.setTimeout(90000);
  // Keep the sample delivery on today's manifest in both tabs, even around midnight in Hebron.
  await context.clock.setFixedTime(new Date("2026-12-27T08:00:00Z"));
  await offlineTiles(page);
  await start(page, "Hala");
  const link = await buyerLink(page);
  const driver = await context.newPage();
  await offlineTiles(driver);
  await start(driver, "Dana");
  await stop(driver, "ABU-1023");
  const driverCode = await code(driver);
  await driver.goto(link);
  const buyerCode = await code(driver);
  expect(buyerCode).not.toBe(driverCode);
  await driver.reload();
  expect(await code(driver)).toBe(buyerCode);
  await page.goto("/dispatch/manifest/u-driver-2");
  await expect(page.getByRole("main")).toContainText("ABU-1023");
  for (const media of ["screen", "print"] as const) {
    await page.emulateMedia({ media });
    const sheet = (await page.getByRole("main").innerText()).replace(/\s/g, "");
    expect(sheet).not.toContain(driverCode);
    expect(sheet).not.toContain(buyerCode);
    expect(sheet).not.toContain("Callcode");
  }
});
