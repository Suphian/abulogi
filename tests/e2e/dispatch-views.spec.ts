import { expect, test } from "@playwright/test";
import { button, start } from "./helpers";

test("Week opens a driver's day by delivery time and returns to the seven days", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-27T08:00:00Z"));
  await start(page, "Hala");
  await button(page, "Week").click();
  await expect(page).toHaveURL(/view=week/);
  const week = page.getByRole("list", { name: "Week" });
  await expect(week.getByRole("listitem")).toHaveCount(7);
  await button(page, "Next week").click();
  await expect(page).toHaveURL(/[?&]week=/);
  await button(page, "This week").click();
  await week.locator('li:has([aria-current="date"])').getByRole("button", { name: /Driver Karam/ }).click();
  await expect(page).toHaveURL(/courier=u-driver-1/);
  await expect(page.getByRole("heading", { name: /09:00–12:00/ })).toBeVisible();
  await expect(button(page, /ABU-1020/)).toBeVisible();
  await expect(button(page, /ABU-1021/)).toHaveCount(0);
  await button(page, "Back to week").click();
  await expect(week).toBeVisible();
  await expect(page.getByRole("heading", { name: /No time set/ })).toHaveCount(0);
});

test("a shared Parcels link restores search, view, sorting, filters and the selected parcel", async ({ page, isMobile }) => {
  await start(page, "Hala");
  await page.goto("/dispatch/parcels");
  const search = page.getByRole("searchbox", { name: "ID, phone, buyer or invoice" });
  await search.fill("ABU-1020");
  if (isMobile) {
    await button(page, "Filter").click();
    await page.getByRole("combobox", { name: "View", exact: true }).selectOption("open");
  } else await button(page, /^All open 1$/).click();
  await page.getByRole("combobox", { name: "Sort by" }).selectOption("amount");
  if (!isMobile) await button(page, "Filter").click();
  await page.getByRole("combobox", { name: "Area" }).selectOption("hebron");
  await button(page, "Apply").click();
  await button(page.getByRole("region", { name: "Parcels" }), /ABU-1020/).click();
  await expect(page).toHaveURL(/parcel=ABU-1020/);
  await page.reload();
  const panel = page.getByRole("dialog", { name: "ABU-1020" }).or(page.getByRole("complementary", { name: "ABU-1020" }));
  await button(panel, "Close").click();
  await expect(search).toHaveValue("ABU-1020");
  if (isMobile) await button(page, "Filter").click();
  await expect(page.getByRole("combobox", { name: "Sort by" })).toHaveValue("amount");
  if (isMobile) await button(page, "Apply").click();
  await expect(button(page, /^All open 1$/)).toHaveAttribute("aria-pressed", "true");
  await button(page, /Remove.*Hebron/).click();
  await expect(page).not.toHaveURL(/area=/);
  await button(page, "Clear").click();
  await expect(search).toHaveValue("");
  await expect(page).not.toHaveURL(/[?&](q|view)=/);
});

test("the Arabic week stacks all seven days on a small phone", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await start(page, "Hala", "ar");
  await button(page, "أسبوع").click();
  const days = page.getByRole("list", { name: "أسبوع" }).getByRole("listitem");
  await expect(days).toHaveCount(7);
  const first = await days.first().boundingBox();
  const second = await days.nth(1).boundingBox();
  expect(second!.y).toBeGreaterThan(first!.y);
  expect(first!.x + first!.width).toBeLessThanOrEqual(360);
  await days.first().getByRole("button").first().click();
  await expect(button(page, "العودة للأسبوع")).toBeVisible();
});
