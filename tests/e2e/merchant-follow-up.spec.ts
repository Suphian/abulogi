import { expect, test } from "@playwright/test";
import { button, field, start, stop, switchPerson } from "./helpers";

test("the merchant chooses whether to reuse the last drop-off for a matching phone", async ({ page }) => {
  await start(page, "Sameer");
  await page.goto("/shop/new");
  const phone = field(page, "Buyer phone");
  const reuse = button(page, "Use this address");
  const to = page.getByRole("group", { name: "Deliver to" });
  const directions = to.getByText("Across from the bakery");
  const town = to.getByRole("combobox", { name: "Town or neighborhood" });
  const pin = to.getByRole("status");
  await phone.fill("0569000102"); // Another shop delivered this parcel.
  await expect(reuse).toHaveCount(0);
  await phone.fill("+970 569 000 101");
  await expect(reuse).toBeVisible();
  await expect(town).toHaveValue("");
  await expect(directions).toHaveCount(0);
  await reuse.click();
  await expect(directions).toBeVisible();
  await expect(page.getByRole("textbox", { name: /^Landmark/ })).toHaveCount(0);
  await expect(town).toHaveCount(0);
  await expect(pin).toContainText("Hebron");
  await expect(pin).toContainText("Pinned");
  await expect(button(to, "Change")).toBeVisible();
  await expect(field(page, "Buyer name")).toHaveValue("");
  await page.reload();
  await expect(pin).toContainText("Hebron");
  await expect(directions).toBeVisible();
  await phone.fill("0569000102");
  await expect(directions).toHaveCount(0);
  await expect(button(to, "Pin this location")).toBeVisible();
  await expect(town).toHaveValue("");
  await expect(pin).not.toContainText("Hebron");
});

test("an existing damage claim prevents a second claim after inspection", async ({ page }) => {
  await start(page, "Omar");
  // The seed already has an open damage claim for this returned parcel.
  await page.goto("/shop/shipments/ABU-1016");
  await page.getByRole("combobox", { name: "Return condition" }).selectOption("damaged");
  await button(page, "Save inspection").click();
  await expect(page.getByText("Damaged", { exact: true })).toBeVisible();
  await expect(button(page, "Open a claim")).toHaveCount(0);
});

test("the shop inspects a return and can review a damage claim before submitting it", async ({ page }) => {
  await start(page, "Karam");
  await stop(page, "ABU-1017");
  await field(page, "Received by").fill("Test Shopkeeper");
  await button(page, "Hand back to shop").click();
  await expect(page.getByRole("main")).toContainText("Returned to shop");
  await switchPerson(page, "Sameer");
  await page.goto("/shop/shipments/ABU-1017");
  const condition = page.getByRole("combobox", { name: "Return condition" });
  await condition.selectOption("damaged");
  await button(page, "Save inspection").click();
  await expect(condition).toHaveCount(0);
  await page.reload();
  await button(page, "Open a claim").click();
  const claim = page.getByRole("dialog", { name: "Claim" });
  await expect(claim.getByRole("combobox", { name: "Request type" })).toHaveValue("claim");
  await expect(claim.getByRole("combobox", { name: "Topic" })).toHaveValue("damaged");
  await field(claim, "Details").fill("The box is damaged");
  await button(claim, "Send request").click();
  await expect(claim).toBeHidden();
  await expect(button(page, "Open a claim")).toHaveCount(0);
});

test("finance assigns the outstanding amount, sees the reminder and clears it with a payment", async ({ page }) => {
  await start(page, "Yazan");
  const queue = page.getByRole("link", { name: "Payment follow-ups" });
  await queue.click();
  const parcel = button(page, /ABU-1013/);
  await expect(parcel).toHaveAccessibleName(/₪50/);
  await parcel.click();
  await button(page, "Assign follow-up").click();
  await page.getByRole("combobox", { name: "Assigned to" }).selectOption({ label: "Nour" });
  await expect(page.getByLabel("Follow-up date")).toHaveValue(/\d{4}-\d{2}-\d{2}/);
  await button(page, "Save follow-up").click();
  await expect(button(page, "Change follow-up")).toBeVisible();
  await page.goto("/office/money");
  await expect(queue).toHaveAccessibleDescription(/Due today 1/);
  await queue.click();
  await expect(parcel).toHaveAccessibleName(/Nour/);
  await parcel.click();
  await button(page, "Record payment").click();
  await field(page, "Receipt number").fill("FOLLOW-1");
  await button(page, "Record payment").click();
  await button(page.getByRole("dialog"), "Confirm").click();
  await expect(button(page, "Change follow-up")).toHaveCount(0);
  await page.goto("/office/money");
  await expect(queue).toHaveCount(0);
});
