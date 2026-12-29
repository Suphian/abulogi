import { expect, test } from "@playwright/test";
import { button, buyerLink, field, start } from "./helpers";

test("a private customer link drops the merchant name even in a signed-in tab", async ({ page }) => {
  await start(page);
  const tracking = await page.getByRole("link", { name: "Customer", exact: true }).getAttribute("href");
  await button(page, "Merchant").click();
  await button(page.getByRole("dialog"), /^Sameer\s/).click();
  await expect(page).toHaveTitle("AbuLogi Merchant");
  await page.goto(tracking!);
  await expect(page.getByRole("main")).toContainText("ABU-1023");
  await expect(page).toHaveTitle("AbuLogi");
  await expect(page.locator(".ui-profile-brand")).toHaveCount(0);
});

test("a customer confirms availability and requests a new day from the tracking link", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-27T08:00:00Z"));
  await start(page);
  await page.getByRole("link", { name: "Customer", exact: true }).click();
  await expect(page.getByRole("main")).toContainText("ABU-1023");
  const summary = page.getByRole("main").locator("header");
  await expect(summary.getByRole("img", { name: "AbuLogi", exact: true })).toBeVisible();
  await expect(summary.getByText("Confirmed", { exact: true })).toBeVisible();
  await expect(summary.getByText(/10:00–14:00/)).toBeVisible();
  await expect(summary.getByText("₪95", { exact: true })).toBeVisible();
  await expect(page.getByText("Wasla Phone Accessories", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Track parcel" }).click();
  await expect(page.getByRole("list", { name: "Where the parcel is" })).toBeVisible();
  await button(page, "Confirm availability").click();
  await expect(page.getByText("Availability confirmed")).toBeVisible();
  await button(page, "Reschedule delivery").click();
  const dialog = page.getByRole("dialog", { name: "Reschedule delivery" });
  await expect(dialog.getByLabel("Preferred day")).toHaveAttribute("min", "2026-12-27");
  await dialog.getByLabel("Preferred day").fill("2026-12-28");
  await button(dialog, "Send request").click();
  await page.reload();
  await expect(page.getByText(/Requested .*28 Dec.*awaiting confirmation/)).toBeVisible();
  await expect(summary.getByText("Original time")).toBeVisible();
  await button(page, "Keep the original time").click();
  await expect(page.getByText("Availability confirmed")).toBeVisible();
  await expect(summary.getByText("Delivery time")).toBeVisible();
});

test("a buyer receives a support reply, files a separate complaint and rates the service", async ({ page, context }) => {
  await start(page, "Hala");
  const buyer = await context.newPage();
  await buyer.goto(await buyerLink(page));
  await buyer.getByRole("link", { name: "Contact support" }).click();
  await button(buyer, "Message support").click();
  await field(buyer, "How can we help?").fill("Can I pick it up?");
  await button(buyer, "Send message").click();
  await expect(buyer.getByText("Awaiting a reply")).toBeVisible();
  await expect(page.getByText("Can I pick it up?")).toBeVisible();
  await button(page, "Save reply").click();
  const reply = page.getByRole("dialog");
  await field(reply, "Reply").fill("Yes, at the hub");
  await button(reply, "Save reply").click();
  await expect(buyer.getByText(/Support replied about/)).toBeVisible();
  await expect(buyer.getByText("Yes, at the hub")).toBeVisible();
  await button(buyer, "Submit a complaint").click();
  await field(buyer, "What happened?").fill("The box was damaged");
  await button(buyer.getByRole("dialog"), "Submit a complaint").click();
  await expect(page.getByText("The box was damaged")).toBeVisible();
  await button(buyer, "4 out of 5").click();
  await buyer.reload();
  await expect(button(buyer, "4 out of 5")).toHaveAttribute("aria-pressed", "true");
  await expect(button(buyer, "Ask a follow-up")).toBeVisible();
  await expect(button(buyer, "Submit a complaint")).toHaveCount(0);
});
