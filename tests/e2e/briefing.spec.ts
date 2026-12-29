import { expect, test } from "@playwright/test";
import { button, start } from "./helpers";

test("readiness opens driver assignment for a waiting parcel", async ({ page }) => {
  await start(page, "Hala");
  await button(page, "Morning briefing").click();
  await button(page.getByRole("dialog"), /^Needs attention/).click();
  const checks = page.getByRole("dialog", { name: "Needs attention" });
  await expect(checks.getByText("No driver", { exact: true }).first()).toBeVisible();
  await button(checks, "Assign").first().click();
  const assignment = page.getByRole("dialog", { name: "Assign", exact: true });
  await expect(assignment.getByRole("combobox", { name: "Driver or carrier" })).toBeVisible();
});

test("morning briefing opens today's parcels, buyer follow-up, capacity and expected cash", async ({ page }) => {
  await start(page, "Hala");
  await button(page, "Morning briefing").click();
  const briefing = page.getByRole("dialog", { name: "Morning briefing" });
  await expect(button(briefing, /^Expected on delivery/)).toContainText("₪");
  await expect(button(briefing, /^Returns/)).toBeVisible();
  await button(briefing, /^Drivers at capacity/).click();
  await expect(page.getByRole("link", { name: /Karam/ }).first()).toBeVisible();
  await button(page.getByRole("dialog"), "Briefing").click();
  await button(briefing, /^Awaiting buyer confirmation/).click();
  const waiting = page.getByRole("dialog", { name: "Awaiting buyer confirmation" });
  await expect(waiting.getByRole("link", { name: "Call buyer" }).first()).toHaveAttribute("href", /^tel:/);
  await waiting.getByRole("link", { name: /ABU-1020/ }).click();
  await expect(page).toHaveURL(/dispatch\/parcels\/ABU-1020$/);
});

test("a dispatcher's approved road hold and release leave the other stops alone", async ({ page }) => {
  await start(page, "Hala");
  await page.goto("/dispatch/exceptions");
  await button(page, /^Road disruptions/).click();
  const area = page.getByRole("group", { name: "Hebron", exact: true });
  await button(area, /^Review stops/).click();
  const review = page.getByRole("dialog", { name: "Hebron", exact: true });
  await expect(review.getByRole("checkbox", { name: "Select ABU-1020" })).toBeChecked();
  await expect(review.getByRole("checkbox", { name: "Select ABU-1022" })).not.toBeChecked();
  await expect(review.getByText(/Simulated notices/)).toBeVisible();
  await button(review, "Hold 1 and notify").click();
  await expect(area.getByText("Road hold", { exact: true })).toBeVisible();
  await button(area, /^Resume selected/).click();
  await button(review, "Resume 1 and notify").click();
  await expect(area).toHaveCount(0);
  await expect(page.getByRole("group", { name: "Dura", exact: true })).toBeVisible();
});

test("dispatch reviews revised times before releasing a road hold", async ({ page, isMobile }) => {
  await start(page, "Hala");
  if (isMobile) await button(page, "Morning briefing").click();
  await button(page, /^Road disruptions/).click();
  const area = page.getByRole("group", { name: "Hebron", exact: true });
  const review = page.getByRole("dialog", { name: "Hebron", exact: true });
  await button(area, /^Review stops/).click();
  await button(review, "Hold 1 and notify").click();
  await button(area, /^Resume selected/).click();
  await review.getByRole("checkbox", { name: "Set a new delivery window" }).check();
  const submit = button(review, "Resume 1 and reschedule");
  await review.getByLabel("To", { exact: true }).fill("09:00");
  await submit.click();
  await expect(review.getByLabel("Day", { exact: true })).toHaveAccessibleDescription(/Choose a valid day/);
  await review.getByLabel("To", { exact: true }).fill("16:30");
  await submit.click();
  await expect(area).toHaveCount(0);
  await page.goto("/dispatch/parcels/ABU-1020");
  await expect(page.getByRole("main").getByText(/16:30/).first()).toBeVisible();
});

test("the Arabic briefing and disruption review fit on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await start(page, "Hala", "ar");
  await button(page, "موجز الصباح").click();
  const briefing = page.getByRole("dialog", { name: "موجز الصباح" });
  await button(briefing, /^عقبات الطريق/).click();
  const roads = page.getByRole("dialog", { name: "عقبات الطريق" });
  await expect(roads.getByRole("group", { name: "الخليل", exact: true })).toBeVisible();
  expect(await roads.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
});
