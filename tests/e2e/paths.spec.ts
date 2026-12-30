import { expect, test } from "@playwright/test";
import {
  assign, button, buyerLink, createOrder, deliver, endShift, field, offlineTiles, start, stop, switchPerson, unfold,
} from "./helpers";

test("the shop can correct directions for an accepted scheduled pickup", async ({ page }) => {
  await start(page, "Sameer");
  const path = "/shop/shipments/ABU-1037";
  await page.goto(path + "/edit");
  await expect(page.getByRole("combobox")).toHaveCount(0);
  await field(page, "Buyer phone").fill("");
  await button(page, "Email").click();
  await field(page, "Email").fill("library@example.test");
  await page.getByRole("textbox", { name: /^Landmark/ }).fill("By the library");
  await button(page, "Save changes").click();
  await expect(page).toHaveURL(path);
  await unfold(page);
  await expect(page.getByText("By the library").first()).toBeVisible();
  await page.goto(path + "/edit");
  await expect(field(page, "Email")).toHaveValue("library@example.test");
  await expect(field(page, "Buyer phone")).toHaveValue("");
});

test("Dana collects and delivers the same shipment", async ({ page }) => {
  const id = "ABU-1023";
  await start(page, "Dana");
  await stop(page, id);
  await button(page, "Picked up").click();
  await expect(page.getByText("With Dana", { exact: true })).toBeVisible();
  await expect(button(page, "Cancel pickup")).toHaveCount(0);
  await button(page, "Start delivery").click();
  await deliver(page, 120, "TRIP-120");

  await switchPerson(page, "Hala");
  await page.goto("/dispatch/parcels/" + id);
  const events = page.getByRole("listitem");
  await expect(events.filter({ hasText: /Picked up.*Dana/ })).toHaveCount(1);
  await expect(events.filter({ hasText: /Delivered.*Dana/ })).toHaveCount(1);
});

test("an old pickup bookmark opens the day board", async ({ page }) => {
  await start(page, "Hala");
  await page.goto("/dispatch/pickups");
  await expect(page).toHaveURL("/dispatch?chip=pickups");
  await expect(page.getByText("Finding a driver", { exact: true }).first()).toBeVisible();
});

test("a driver confirms cancellation and an old dialog cannot cancel the replacement", async ({ page, context }) => {
  const id = "ABU-1023";
  await start(page, "Dana");
  await stop(page, id);
  const office = await context.newPage();
  await start(office, "Nour");
  await office.goto("/dispatch/parcels/" + id);
  await button(office, "Cancel pickup").click();
  const original = office.getByRole("dialog");
  await expect(original).toBeVisible();
  await expect(button(page, "Cancel pickup")).toBeHidden();
  await page.getByText("More actions", { exact: true }).click();
  await button(page, "Cancel pickup").click();
  const dialog = page.getByRole("dialog", { name: "Cancel pickup?" });
  await button(dialog, "Keep pickup").click();
  await expect(button(page, "Picked up")).toBeVisible();
  await button(page, "Cancel pickup").click();
  await button(dialog, "Cancel pickup").click();
  await expect(page).toHaveURL("/driver?view=deliveries");
  await switchPerson(page, "Hala");
  await page.goto("/dispatch/parcels/" + id);
  await assign(page, "Karam");
  await button(original, "Cancel pickup").click();
  await expect(original).toContainText("Pickup assignment changed. Nothing was cancelled.");
  await expect(page.getByRole("link", { name: /^Driver Karam/ })).toBeVisible();
  await button(page, "Cancel pickup").click();
  await button(page.getByRole("dialog"), "Cancel pickup").click();
  await expect(page.getByRole("main")).toContainText("Finding a driver");
});

test("dispatch schedules a buyer-agreed retry after a failed stop", async ({ page }) => {
  const id = "ABU-1020";
  await page.clock.setFixedTime(new Date("2026-12-27T08:00:00Z"));
  await start(page, "Karam");
  await stop(page, id);
  await button(page, "Could not deliver").click();
  const failure = page.getByRole("dialog", { name: "Could not deliver" });
  await failure.getByRole("combobox", { name: "Reason" }).selectOption({ label: "No answer" });
  await failure.getByRole("combobox", { name: "Who acts next" }).selectOption({ label: "Dispatch" });
  await button(failure, "Save").click();
  await expect(page.getByRole("img", { name: "Delivery failed" })).toBeVisible();

  await switchPerson(page, "Hala");
  await page.goto("/dispatch/parcels/" + id);
  await expect(page.getByRole("main")).toContainText("No answer");
  await button(page, "Schedule retry").click();
  const retry = page.getByRole("dialog", { name: "Schedule retry" });
  await retry.getByLabel("From", { exact: true }).fill("15:00");
  await retry.getByLabel("To", { exact: true }).fill("17:00");
  await retry.getByRole("checkbox", { name: "The buyer agreed" }).check();
  await button(retry, "Save window").click();
  await expect(page.getByRole("main")).toContainText("Retry scheduled");
  await switchPerson(page, "Karam");
  await stop(page, id);
  await expect(page.getByRole("main")).toContainText("15:00–17:00");
  await button(page, "Start delivery").click();
  await deliver(page, 230, "RETRY-230");
});

test("a return reaches the shop with a named recipient", async ({ page }) => {
  await start(page, "Karam");
  await stop(page, "ABU-1017");
  await expect(page.getByRole("img", { name: "Returning to shop" })).toBeVisible();
  await field(page, "Received by").fill("Test Shopkeeper");
  await button(page, "Hand back to shop").click();
  await expect(page.getByRole("main")).toContainText("Returned to shop");
  await switchPerson(page, "Sameer");
  await page.goto("/shop/shipments/ABU-1017");
  await expect(page.getByRole("main")).toContainText("Returned to shop");
  await expect(page.getByRole("definition").filter({ hasText: "Test Shopkeeper" })).toBeVisible();
});

test("a part payment leaves a balance that can be collected later", async ({ page }) => {
  const id = "ABU-1020";
  await page.clock.setFixedTime(new Date("2026-12-27T08:00:00Z"));
  await start(page, "Karam");
  await stop(page, id);
  await deliver(page, 230, "PART-170", 170);
  await expect(page.getByRole("main")).toContainText("₪60");
  await switchPerson(page, "Sameer");
  await page.goto("/shop/shipments/" + id);
  await expect(page.getByRole("main")).toContainText("Delivered · part paid");
  await expect(page.getByRole("main")).toContainText(/Still due\s*₪60/);

  await switchPerson(page, "Karam");
  await stop(page, id);
  await page.getByRole("link", { name: "Record the rest" }).click();
  await expect(page.getByRole("main")).toContainText("₪60");
  await field(page, "Amount collected").fill("30");
  await expect(field(page, "Why only part?")).toBeVisible();
  await field(page, "Amount collected").fill("60");
  await expect(field(page, "Why only part?")).toHaveCount(0);
  await field(page, "Receipt number").fill("REST-60");
  await button(page, "Record the rest").click();
  await expect(page.getByRole("heading", { name: "Payment recorded" })).toBeVisible();
  await switchPerson(page, "Sameer");
  await page.goto("/shop/shipments/" + id);
  await unfold(page);
  const main = page.getByRole("main");
  await expect(main).toContainText("Delivered · payout pending");
  await expect(main).toContainText(/Paid\s*₪230\s*Still due\s*₪0/);
  await expect(main.getByText("PART-170", { exact: true })).toBeVisible();
  await expect(main.getByText("REST-60", { exact: true })).toBeVisible();
});

test("finance refunds ₪25 on a paid shipment and the shop sees it", async ({ page }) => {
  await start(page, "Yazan");
  await page.goto("/office/money");
  await button(page, /^Money book/).click();
  await button(page, /(?=.*ABU-1001)(?=.*Buyer payment)/).click();
  await button(page, "Issue refund").click();
  await field(page, "Amount").fill("25");
  await field(page, "Refund number").fill("TEST-REFUND-25");
  await field(page, "Reason").fill("Price adjustment");
  await button(page, "Issue refund").click();
  const dialog = page.getByRole("dialog", { name: "Issue refund" });
  await expect(dialog).toContainText("₪25");
  await button(dialog, "Confirm").click();
  const details = page.getByRole("complementary").or(page.getByRole("dialog"));
  await expect(details.getByText("TEST-REFUND-25", { exact: true })).toBeVisible();

  await switchPerson(page, "Sameer");
  await page.goto("/shop/shipments/ABU-1001");
  await unfold(page);
  await expect(page.getByRole("definition").filter({ hasText: "TEST-REFUND-25" })).toBeVisible();
  await expect(page.getByRole("list", { name: "Where the parcel is" })).toContainText("Refunded ₪25");
  await expect(page.locator("details").getByRole("listitem").filter({ hasText: "Refunded" })).toContainText("₪25");
});

test("a ₪10 cash shortage requires a note and reaches finance", async ({ page }) => {
  await start(page, "Karam");
  await page.goto("/driver/shift");
  await expect(page.getByRole("main")).toContainText(/Hand over\s*₪100/);
  await field(page, "Cash handed over").fill("90");
  await expect(page.getByRole("main").getByRole("status")).toContainText("-₪10");
  await button(page, "End shift").click();
  await expect(page.getByText("Explain the difference.")).toBeVisible();
  await field(page, "Note").fill("Till recount is short");
  await endShift(page);

  await switchPerson(page, "Yazan");
  await page.goto("/office/close");
  await button(page, /^Karam .*₪90$/).click();
  await expect(page.getByText("Till recount is short")).toBeVisible();
  await expect(page.getByRole("definition").filter({ hasText: /^₪10$/ })).toBeVisible();
  await button(page, "Flag difference").click();
  await page.goto("/office/close");
  const shortages = page.getByRole("region", { name: "Shortages", exact: true });
  await expect(button(shortages, /^Karam .*Shortage ₪10.*₪90$/)).toBeVisible();
});

test("a duplicate carrier CSV row is flagged and only one delivery is imported", async ({ page }) => {
  await start(page, "Hala");
  await page.goto("/dispatch/import");
  await button(page, "Use the sample file").click();
  const csv = field(page, "Paste CSV");
  const [, row, duplicate] = (await csv.inputValue()).trim().split(/\r?\n/);
  expect(row).toContain("ABU-1024,delivered,212.00,");
  expect(duplicate).toBe(row);
  await expect(page.getByText("Duplicate parcel in this file", { exact: true })).toBeVisible();
  await expect(button(page, "Import results")).toHaveCount(0);
  await button(page, "Leave out rows with problems").click();
  await button(page, "Import results").click();
  await button(page.getByRole("dialog"), "Import results").click();
  await expect(page.getByText("Results imported · 1")).toBeVisible();
  await page.goto("/dispatch/parcels/ABU-1024");
  await expect(page.getByText(row.split(",")[3], { exact: true })).toHaveCount(1);
  await expect(page.getByRole("listitem").filter({ hasText: /Delivered.*South Express/ })).toHaveCount(1);
});

test("the buyer refuses on the private page and dispatch sees the hold", async ({ page, context }) => {
  await start(page, "Hala");
  const link = await buyerLink(page);
  const buyer = await context.newPage();
  await offlineTiles(buyer);
  await buyer.goto(link);
  await expect(buyer.getByRole("main")).toContainText("Wasla Phone Accessories");
  if (await buyer.evaluate(() => matchMedia("(width < 64rem)").matches)) {
    await buyer.getByText("Delivery options", { exact: true }).click();
  }
  await button(buyer, "Refuse delivery").click();
  await field(buyer, "Reason").fill("Ordered by mistake");
  await button(buyer, "Confirm refusal").click();
  await expect(buyer.getByRole("status").filter({ hasText: "You refused delivery" })).toBeVisible();
  await expect(button(buyer, "Confirm availability")).toHaveCount(0);
  await expect(page.getByRole("main")).toContainText("Buyer refused");
  await expect(page.getByRole("main")).toContainText("Ordered by mistake");
  await expect(button(page, "Lift hold")).toBeVisible();
});

test("a driver counts cash only and finance matches the electronic payment", async ({ page }) => {
  await start(page, "Karam");
  await stop(page, "ABU-1020");
  await deliver(page, 230, "BANK-230", 230, "Electronic");
  await page.goto("/driver/shift");
  const main = page.getByRole("main");
  await expect(main.getByText("BANK-230", { exact: true })).toBeVisible();
  await expect(main).toContainText(/You keep\s*₪40\s*Hand over\s*₪80/);
  await field(page, "Cash handed over").fill("80");
  await expect(main.getByRole("status")).toContainText("₪0");
  await endShift(page);
  await switchPerson(page, "Yazan");
  await page.goto("/office/close");
  await button(page, /^Karam .*Electronic payment.*₪230$/).click();
  await button(page, "Match").click();
  await expect(button(page, "Match")).toBeHidden();
});

test("a double tap on Create parcel creates just one shipment", async ({ page, hasTouch }) => {
  await start(page, "Sameer");
  const id = await createOrder(page, hasTouch ? "doubleTap" : "doubleClick");
  await page.goto("/shop/shipments");
  // A second parcel would have its own invoice number, so look for the buyer.
  await page.getByRole("searchbox", { name: "Search shipments" }).fill("Test Buyer");
  const orders = page.getByRole("region", { name: "Shipments" }).getByRole("listitem");
  await expect(orders).toHaveCount(1);
  await expect(orders.getByRole("link", { name: /Test Buyer/ }))
    .toHaveAttribute("href", new RegExp("^/shop/shipments/" + id + "(?:[?]|$)"));
});

test("Hala plans the day and every waiting parcel gets a driver", async ({ page }) => {
  // A fixed morning, so the plan is the same whenever the tests run.
  await page.clock.setFixedTime(new Date("2026-12-27T08:00:00Z"));
  await start(page, "Hala");
  await page.goto("/dispatch/parcels/ABU-1038");
  const main = page.getByRole("main");
  const assignDriver = button(main, "Assign a driver");
  const assigned = main.getByRole("link", { name: /^Driver (Dana|Karam|Tariq)/ });
  await expect(assigned).toHaveCount(0);
  await expect(assignDriver).toHaveAttribute("data-variant", "primary");

  await page.goto("/dispatch");
  await button(page, "Plan day").click();
  await expect(page.getByText(/4 newly assigned/)).toBeVisible();
  await button(page, "Cancel").click();
  await page.goto("/dispatch/parcels/ABU-1038");
  await expect(assignDriver).toHaveAttribute("data-variant", "primary");
  await expect(assigned).toHaveCount(0);

  await page.goto("/dispatch");
  await button(page, "Plan day").click();
  await button(page, "Use this plan").click();
  await expect(button(page, "Use this plan")).toBeHidden();
  await page.goto("/dispatch/parcels/ABU-1038");
  await expect(assigned).toBeVisible();
  await expect(assignDriver).toHaveAttribute("data-variant", "quiet");
  const has = (name: string) => main.getByRole("link", { name: new RegExp("^Driver " + name) }).isVisible();
  await switchPerson(page, await has("Tariq") ? "Tariq" : await has("Dana") ? "Dana" : "Karam");
  await stop(page, "ABU-1038");
});
