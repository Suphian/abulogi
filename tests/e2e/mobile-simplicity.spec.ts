import { expect, test } from "@playwright/test";
import { button, offlineTiles, start } from "./helpers";

test("parcel actions stay off the phone view and cancellation still needs confirmation", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await offlineTiles(page);
  await start(page, "Sameer");
  await page.goto("/shop/shipments/ABU-1031");
  const main = page.getByRole("main");
  const actions = button(main, "Parcel actions");
  const qr = main.getByRole("link", { name: "Show QR code" });
  await expect(qr).toBeVisible();
  await expect(main.getByRole("link", { name: "Edit" })).toBeHidden();
  await expect(button(main, "Cancel parcel")).toBeHidden();
  await expect(button(main, "Get help")).toBeHidden();
  await expect(main.getByRole("list", { name: "Where the parcel is" })).toBeVisible();
  await actions.click();
  const menu = page.getByRole("menu", { name: "Parcel actions" });
  await expect(menu.getByRole("menuitem")).toHaveText(["Edit parcel", "Get help", "Cancel parcel"]);
  await menu.getByRole("menuitem", { name: "Cancel parcel" }).click();
  const dialog = page.getByRole("dialog", { name: "Cancel parcel" });
  await expect(dialog.getByText(/undo this cancellation/)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(qr).toBeVisible();
  await page.goto("/shop/shipments/ABU-1020");
  await actions.click();
  await expect(menu.getByRole("menuitem")).toHaveText(["Ask for a return", "Get help"]);
  await expect(qr).toBeHidden();
});

test("the phone dispatch list keeps batch assignment opt-in", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await start(page, "Hala");
  const main = page.getByRole("main");
  const select = main.getByRole("checkbox", { name: /^Select ABU-/ });
  await expect(select).toHaveCount(0);
  await button(main, "More actions").click();
  await page.getByRole("menuitem", { name: "Select parcels" }).click();
  await select.first().check();
  await expect(button(main, "Assign")).toBeVisible();
  await button(main, "Clear selection").click();
  await expect(select).toHaveCount(0);
  await expect(button(main, "Morning briefing")).toBeVisible();
});
