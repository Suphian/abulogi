import { expect, test } from "@playwright/test";
import { assign, button, field, offlineTiles, start, stop, switchPerson, trackingNumber, unfold } from "./helpers";

test("a shop books the town and the recipient sends the driver the exact door", async ({ page, context }) => {
  test.setTimeout(90_000);
  const shop = page;
  const staff = await context.newPage();
  const buyer = await context.newPage();
  for (const tab of [shop, staff, buyer]) await offlineTiles(tab);
  await shop.clock.setFixedTime(new Date("2026-12-27T08:00:00Z"));
  await start(shop, "Sameer");
  await shop.goto("/shop/new");
  await field(shop, "Town or neighborhood").selectOption("Hebron");
  await field(shop, "Buyer name").fill("Test Buyer");
  await field(shop, "Buyer phone").fill("0569000999");
  await button(shop, "Continue").click();
  await field(shop, "Weight").fill("0.9");
  await button(shop, "Continue").click();
  await field(shop, "Item price").fill("150");
  await button(shop, "Create parcel").click();
  await expect(shop).toHaveURL(/\/shop\/shipments\/ABU-\d+$/);
  const id = new URL(shop.url()).pathname.split("/").pop()!;
  await unfold(shop);
  const tracking = shop.getByRole("link", { name: trackingNumber });
  await expect(tracking).toBeVisible();

  await start(staff, "Hala");
  await staff.goto("/dispatch/parcels/" + id);
  const link = staff.getByRole("link", { name: "Open buyer page" });
  await expect(link).toHaveAttribute("href", /^\/b\/.+/);
  await buyer.goto((await link.getAttribute("href"))!);
  const card = buyer.getByRole("region", { name: "Your driver" });
  await expect(card).toHaveCount(0);
  await assign(staff, "Karam");
  await expect(button(card, "Share exact location")).toBeVisible();

  await switchPerson(staff, "Karam");
  await stop(staff, id);
  await button(staff, "Request location").click();
  await expect(staff.getByText("Waiting for a pin")).toBeVisible();
  await button(staff, "Picked up").click();
  const navigate = staff.getByRole("link", { name: "Navigate" });
  await expect(staff.getByRole("link", { name: "Area map" })).toBeVisible();
  await expect(navigate).toHaveCount(0);
  await button(card, /1 new message.*Can you share the exact delivery location/).click();
  const chat = buyer.getByRole("dialog", { name: "Karam" });
  await button(chat, "Share exact location").click();
  const map = buyer.getByRole("dialog", { name: "Delivery in Hebron" });
  const share = button(map, "Share with driver");
  const paste = field(map, "Or paste a map link");
  await expect(share).toBeDisabled();
  await paste.fill("31.7001, 35.2161");
  await share.click();
  await expect(map.getByRole("alert")).toHaveText("Choose a spot in the delivery area.");
  await expect(navigate).toHaveCount(0);
  await paste.fill("31.53263, 35.09983");
  await share.click();
  await expect(map).toHaveCount(0);
  await expect(chat.getByRole("log")).toContainText("Delivery location shared");
  await button(chat, "Close").click();
  await expect(card).toContainText("Sent to driver");
  await expect(navigate).toHaveAttribute("href", /destination=31\.53263%2C35\.09983$/);

  // A correction changes navigation in the other tab without a reload.
  await button(card, "Change location").click();
  await paste.fill("31.53271, 35.09971");
  await share.click();
  await expect(navigate).toHaveAttribute("href", /destination=31\.53271%2C35\.09971$/);
  await button(staff, "Message").click();
  await expect(staff.getByRole("dialog").getByRole("link", { name: "Open in Google Maps" }))
    .toHaveAttribute("href", /query=31\.53271%2C35\.09971$/);
  await button(staff.getByRole("dialog"), "Close").click();
  await staff.reload();
  await expect(navigate).toHaveAttribute("href", /destination=31\.53271%2C35\.09971$/);
  await expect(staff.getByRole("main")).toContainText("Location from recipient");
  await expect(staff.getByRole("main")).not.toContainText("0569000999");

  const coordinates = /31\.532(?:63|71)|35\.099(?:83|71)/;
  expect(await shop.getByRole("main").innerHTML()).not.toMatch(coordinates);
  await tracking.click();
  await expect(shop).toHaveURL(/\/track\/\d+$/);
  await expect(shop.getByRole("main")).toContainText("Hebron");
  expect(await shop.getByRole("main").innerHTML()).not.toMatch(coordinates);
  await expect(button(shop, "Share exact location")).toHaveCount(0);
});
