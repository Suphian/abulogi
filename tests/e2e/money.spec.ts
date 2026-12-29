import { expect, test } from "@playwright/test";
import { button, chooseLanguage, deliver, endShift, field, fillOrder, offlineTiles, start, stop, switchPerson } from "./helpers";

test("the two prices and the prepaid deduction fit a 360px shop screen in both languages", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await start(page, "Sameer");
  await fillOrder(page);
  await field(page, "Item price").fill("200");
  const main = page.getByRole("main");
  await expect(main).toContainText(/Customer pays\s*₪220\s*Driver gets\s*₪20\s*AbuLogi 2.5%\s*₪5.50\s*You get\s*₪194.50/);
  await page.getByRole("radio", { name: "Already paid" }).check();
  await expect(main).toContainText(/Customer pays\s*₪20.*You get\s*-₪0.50/);
  await field(page, "Delivery fee").fill("0");
  await button(page, "Create parcel").click();
  await expect(field(page, "Delivery fee")).toBeFocused();
  await field(page, "Delivery fee").fill("24");
  await chooseLanguage(page, "ar");
  await expect(main).toContainText(/يدفع الزبون\s*₪24.*لك\s*-₪0.60/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});

test("a prepaid item still has a delivery receipt and an electronic fee payable to the driver", async ({ page, context }) => {
  test.setTimeout(120_000);
  await offlineTiles(page);
  await start(page, "Hala");
  await page.goto("/dispatch/parcels/ABU-1022");
  const buyer = await context.newPage();
  const link = page.getByRole("link", { name: "Open buyer page" });
  await expect(link).toHaveAttribute("href", /^\/b\/.+/);
  await buyer.goto((await link.getAttribute("href"))!);
  await expect(buyer.getByRole("main")).toContainText(/Item\s*Paid\s*Delivery\s*₪20\s*Total\s*₪20/);

  await switchPerson(page, "Karam");
  await page.goto("/driver/shift");
  await field(page, "Cash handed over").fill("100");
  await endShift(page);
  await stop(page, "ABU-1022");
  await expect(page.getByRole("main")).toContainText(/Your fee\s*₪20/);
  await expect(page.getByRole("main")).not.toContainText(/AbuLogi 2\.5%|You get|₪0\.50/);
  await button(page, "Start delivery").click();
  await deliver(page, 20, "PREPAID-20", 20, "Electronic");
  await expect(buyer.getByRole("main")).toContainText(/Paid\s*₪20/);
  await page.goto("/driver/shift");
  await expect(page.getByRole("main")).toContainText(/Hand over\s*₪0\s*AbuLogi owes you\s*₪20/);
  await field(page, "Cash handed over").fill("0");
  await endShift(page);
  await switchPerson(page, "Yazan");
  await page.goto("/office/close");
  await button(page.getByRole("region", { name: "To match" }), /^Karam .*Electronic payment.*₪20$/).click();
  await button(page, "Match").click();
  await button(page, "Mark driver paid").click();
  await button(page.getByRole("dialog", { name: "Mark driver paid" }), "Confirm").click();
  await expect(page.getByText("Paid to driver", { exact: true })).toBeVisible();
  await expect(button(page, "Mark driver paid")).toHaveCount(0);
});
