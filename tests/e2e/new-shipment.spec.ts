import { expect, test } from "@playwright/test";
import { stateKey } from "../../src/data/storage";
import { button, field, fillOrder, start, stop, switchPerson } from "./helpers";

test("a new shipment reaches a driver, who accepts it and cancels, and the shop hears both", async ({ page }) => {
  await start(page, "Sameer");
  // A sample saved before the free driver existed, with one more parcel in it.
  await page.evaluate(key => {
    const state = JSON.parse(localStorage.getItem(key)!);
    state.users = state.users.filter((user: { id: string }) => user.id !== "u-driver-3");
    localStorage.setItem(key, JSON.stringify(state));
  }, stateKey);
  await page.reload();
  await fillOrder(page);
  // The suggested fee is higher in the evening. This one is the same at any hour, and no other job pays it.
  await field(page, "Delivery fee").fill("41");
  await button(page, "Create parcel").click();
  await page.waitForURL(/\/shop\/shipments\/ABU-\d+$/);
  const shipment = new URL(page.url()).pathname, id = shipment.split("/").pop()!, main = page.getByRole("main");
  await expect(main.getByText(/^[1-9]\d* drivers? can see it$/).first()).toBeVisible();

  await switchPerson(page, "Tariq");
  await page.goto("/driver?view=available");
  const job = page.getByRole("region", { name: "New work" }).getByRole("listitem").filter({ hasNotText: "in total" })
    .filter({ hasText: "You earn ₪41" });
  await expect(job).toContainText("Khutwa Shoes · Hebron");
  await button(job, "Accept").click();
  await stop(page, id);

  await switchPerson(page, "Sameer");
  await page.goto(shipment);
  await expect(main.getByText("Pickup confirmed", { exact: true }).first()).toBeVisible();
  await expect(main.getByText(/Tariq.*Kia Rio/).first()).toBeVisible();

  await switchPerson(page, "Tariq");
  await stop(page, id);
  await page.getByText("More actions", { exact: true }).click();
  await button(page, "Cancel pickup").click();
  await button(page.getByRole("dialog", { name: "Cancel pickup?" }), "Cancel pickup").click();
  await expect(page.getByRole("dialog", { name: "Cancel pickup?" })).toBeHidden();

  await switchPerson(page, "Sameer");
  await page.goto(shipment);
  await expect(main.getByText("Finding a driver", { exact: true }).first()).toBeVisible();
  await expect(main.getByText("Pickup cancelled. We’re looking for another driver.")).toBeVisible();
});
