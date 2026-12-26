import { expect, test } from "@playwright/test";
import { assign, button, createOrder, deliver, endShift, field, start, stop, switchPerson, unfold } from "./helpers";

test("Khutwa Shoes · ₪150 from order to payout", async ({ page }) => {
  test.setTimeout(120_000);
  const receipt = "SHOES-CASH-150";
  const reference = "TEST-TRANSFER-150";
  const main = page.getByRole("main");

  const id = await test.step("Sameer creates a cash-on-delivery order", async () => {
    // Start before the same-day cutoff in Hebron, regardless of CI time.
    await page.clock.setFixedTime(new Date("2026-12-27T08:00:00Z"));
    await start(page, "Sameer");
    return createOrder(page);
  });

  await test.step("Hala confirms the amount and window and assigns Karam", async () => {
    await switchPerson(page, "Hala");
    await page.goto("/dispatch/parcels/" + id);
    await expect(main.getByText("TEST-SHOES-150", { exact: true })).toBeVisible();
    await expect(main.getByText("₪150", { exact: true }).first()).toBeVisible();
    await button(page, "Confirm order").click();
    const dialog = page.getByRole("dialog", { name: "Confirm order" });
    await dialog.getByLabel("Day", { exact: true }).fill("2026-12-27");
    await dialog.getByLabel("From", { exact: true }).fill("10:00");
    await dialog.getByLabel("To", { exact: true }).fill("13:00");
    await button(dialog, "Save window").click();
    await expect(main.getByRole("definition").filter({ hasText: "10:00–13:00" })).toBeVisible();
    await assign(page, "Karam");
  });

  await test.step("Karam picks up, leaves and collects exactly ₪150 with signed proof", async () => {
    await switchPerson(page, "Karam");
    await stop(page, id);
    await button(page, "Picked up").click();
    await expect(main.getByText("With Karam", { exact: true })).toBeVisible();
    await button(page, "Start delivery").click();
    await expect(main.getByRole("img", { name: "Out for delivery" })).toBeVisible();
    await deliver(page, 150, receipt);
  });

  const shipment = "/shop/shipments/" + id;
  await test.step("Sameer sees the delivery and proof while payment is pending", async () => {
    await switchPerson(page, "Sameer");
    await page.goto(shipment);
    await unfold(page);
    await expect(main.getByText("Delivered · payout pending", { exact: true })).toBeVisible();
    await expect(main.getByRole("img", { name: "Signature" })).toBeVisible();
    await expect(main.getByRole("definition").filter({ hasText: "Test Buyer" })).toBeVisible();
    await expect(main.getByText(receipt, { exact: true })).toBeVisible();
    await expect(main.getByText("₪130", { exact: true })).toBeVisible();
  });

  await test.step("Karam hands over this receipt and the ₪100 already on hand", async () => {
    await switchPerson(page, "Karam");
    await page.goto("/driver/shift");
    await expect(main.getByText(receipt, { exact: true })).toBeVisible();
    await expect(main.getByText("R-ABU-1013", { exact: true })).toBeVisible();
    await expect(main.getByText("₪250", { exact: true })).toBeVisible();
    await field(page, "Cash counted").fill("250");
    await expect(main.getByRole("status")).toContainText("₪0");
    await endShift(page);
  });

  const payout = await test.step("Yazan matches the cash and prepares a payout he cannot approve", async () => {
    await switchPerson(page, "Yazan");
    await page.goto("/office/close");
    await button(page, /^Karam .*₪250$/).click();
    await expect(button(page, new RegExp(id + ".*" + receipt + ".*₪150"))).toBeVisible();
    await button(page, "Match").click();
    await expect(button(page, "Match")).toBeHidden();
    await page.goto("/office/settlements");
    await button(page, /^Khutwa Shoes .*parcels/).click();
    await expect(button(page, new RegExp(id + ".*₪130"))).toBeVisible();
    await button(page, "Prepare payout").click();
    await expect(page.getByText("You prepared this payout. Ask another approver to review it.")).toBeVisible();
    await expect(button(page, "Approve payout")).toHaveCount(0);
    const batch = new URL(page.url()).searchParams.get("payout");
    expect(batch).toBeTruthy();
    return "/office/settlements?payout=" + batch;
  });

  await test.step("Maha approves that batch and Yazan confirms the transfer reference", async () => {
    await switchPerson(page, "Maha");
    await page.goto(payout);
    await expect(button(page, new RegExp(id + ".*₪130"))).toBeVisible();
    await button(page, "Approve payout").click();
    await expect(page.getByRole("definition").filter({ hasText: "Maha" })).toBeVisible();
    await switchPerson(page, "Yazan");
    await page.goto(payout);
    await field(page, "Transfer reference").fill(reference);
    await button(page, "Mark as sent").click();
    const dialog = page.getByRole("dialog", { name: "Mark as sent" });
    await expect(dialog).toContainText(reference);
    await button(dialog, "Confirm").click();
    await expect(page.getByRole("definition").filter({ hasText: reference })).toBeVisible();
  });

  await test.step("Sameer sees Paid, the net amount and transfer", async () => {
    await switchPerson(page, "Sameer");
    await page.goto(shipment);
    await unfold(page);
    await expect(main.getByText("Paid", { exact: true }).first()).toBeVisible();
    await expect(main.getByRole("listitem").filter({ hasText: "Shop paid" })).toContainText("₪130");
    await page.goto("/shop/payouts");
    await button(page, /^Paid to you/).click();
    await expect(button(page, new RegExp(reference))).toBeVisible();
  });
});
