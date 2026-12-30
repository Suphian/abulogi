import { expect, test, type Page } from "@playwright/test";
import { buyerLink, offlineTiles, openPhoneMenu, start } from "./helpers";

async function send(page: Page, text: string) {
  await page.getByRole("textbox", { name: "Write a message" }).fill(text);
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.getByRole("log")).toContainText(text);
}

test("merchant and dispatch exchange support replies across tabs", async ({ page, context }) => {
  test.setTimeout(60000);
  await start(page, "Sameer");
  const messages = page.locator(".ui-sidebar-tools:visible").getByRole("button", { name: "Messages" });
  if (await page.locator(".ui-phone-brand").isVisible()) {
    const menu = await openPhoneMenu(page);
    await menu.getByRole("link", { name: "Messages" }).click();
    await page.getByRole("link", { name: "Customer support" }).click();
  } else if (await page.evaluate(() => matchMedia("(hover: hover)").matches)) {
    await messages.hover();
    await page.getByRole("link", { name: "Customer support" }).click();
  } else {
    await messages.click();
    await page.getByRole("link", { name: "Customer support" }).click();
  }
  await send(page, "Can you help with a pickup?");
  const staff = await context.newPage();
  await offlineTiles(staff);
  await start(staff, "Hala");
  await staff.goto("/messages");
  await staff.getByRole("link", { name: "Chats", exact: true }).click();
  await staff.getByRole("listitem").filter({ hasText: "Can you help with a pickup?" }).getByRole("button").click();
  await send(staff, "Which shipment?");
  await expect(page.getByRole("log")).toContainText("Which shipment?");
  await page.reload();
  await expect(page.getByRole("log")).toContainText("Which shipment?");
});

test("customers exchange messages with their merchant on a private link", async ({ page, context }) => {
  test.setTimeout(60000);
  await offlineTiles(page);
  await start(page, "Hala");
  const buyer = await context.newPage();
  await offlineTiles(buyer);
  await buyer.goto(await buyerLink(page));
  await buyer.getByText("Help & feedback").click();
  await buyer.getByRole("button", { name: "Chat with the shop" }).click();
  await send(buyer, "Is my charger included?");
  const merchant = await context.newPage();
  await start(merchant, "Omar");
  await merchant.goto("/messages?chat=inbox");
  await merchant.getByRole("listitem").filter({ hasText: "Is my charger included?" }).getByRole("button").click();
  await send(merchant, "Yes, it is included.");
  await expect(buyer.getByRole("log")).toContainText("Yes, it is included.");
});
