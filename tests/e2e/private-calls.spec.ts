import { expect, test, type Page } from "@playwright/test";
import { buyerLink, offlineTiles, start, stop } from "./helpers";

const label = "Your call code (demo)";

async function code(page: Page) {
  const privateCode = page.getByRole("group", { name: label });
  await expect(privateCode).toBeVisible();
  const text = (await privateCode.innerText()).replace(/\s/g, "");
  const digits = text.match(/\d{10}$/)?.[0];
  if (!digits) throw new Error("Missing private call code");
  return digits;
}

test("only the customer and assigned driver see their own codes, including in a signed-in tab", async ({ page, context }) => {
  test.setTimeout(90000);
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
  await driver.emulateMedia({ media: "print" });
  await expect(driver.getByRole("group", { name: label })).toHaveCount(0);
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
