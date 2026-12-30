import { expect, test, type Page } from "@playwright/test";
import { button, createOrder, field, goToStep, start, stop, switchPerson, unfold } from "./helpers";

const today = "2026-12-27";
const fragile = (page: Page) => page.getByRole("main").getByText("Fragile", { exact: true });

/** The new parcel is ready to assign as soon as the shop sends it. */
async function chooseDriver(page: Page, id: string) {
  await switchPerson(page, "Hala");
  await page.goto("/dispatch/parcels/" + id);
  await expect(page.getByRole("main")).toContainText("Finding a driver");
  await button(page, "Assign a driver").click();
  const assign = page.getByRole("dialog", { name: "Assign" });
  return { assign, driver: assign.getByRole("combobox", { name: "Driver or carrier" }) };
}

test.beforeEach(({ page }) => page.clock.setFixedTime(new Date(today + "T08:00:00Z")));

test("a shop limits who carries a fragile parcel, and dispatch can only pick a driver who fits", async ({ page }) => {
  // Ali rides a motorbike.
  await start(page, "Rami");
  await page.goto("/office/users?user=u-suspended");
  await button(page, "Reactivate").click();
  await expect(button(page, "Suspend")).toBeVisible();

  await switchPerson(page, "Sameer");
  await page.goto("/shop/new");
  await goToStep(page, "Parcel");
  await expect(field(page, "Weight")).toBeVisible();
  await button(page, "Vehicle Any").click();
  const choices = page.getByRole("dialog", { name: "Vehicle" });
  await choices.getByRole("checkbox", { name: "Car" }).check();
  await choices.getByRole("checkbox", { name: "Van" }).check();
  await button(choices, "Done").click();
  await expect(button(page, "Vehicle Car or van")).toBeFocused();
  await page.getByRole("switch", { name: "Fragile" }).check();
  // The rest is typed after a reload, so this also keeps a half-typed parcel.
  const id = await createOrder(page);
  await expect(fragile(page)).toBeVisible();
  await expect(page.getByRole("main")).toContainText("Car or van");

  const { assign, driver } = await chooseDriver(page, id);
  await expect(fragile(page)).toBeVisible();
  await expect(driver).toHaveAccessibleDescription("Vehicle: Car or van");
  await expect(driver.getByRole("option", { name: "Ali · Motorbike" })).toBeDisabled();
  await driver.selectOption({ label: "Karam · Van" });
  await button(assign, "Save assignment").click();
  await expect(assign).toBeHidden();

  // The buyer hears nothing about either.
  const link = await page.getByRole("link", { name: "Open buyer page" }).getAttribute("href");
  await switchPerson(page, "Karam");
  await page.goto("/driver?view=deliveries");
  await expect(page.getByRole("button", { name: /Test Buyer Fragile/ })).toBeVisible();
  await stop(page, id);
  await expect(fragile(page)).toBeVisible();
  await page.goto(link!);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.locator("body")).not.toContainText(/fragile|vehicle|car or van/i);
});

test("a large box rules out bikes, and says so when no driver is left", async ({ page }) => {
  await start(page, "Sameer");
  await page.goto("/shop/new");
  await goToStep(page, "Parcel");
  await page.getByRole("combobox", { name: "Size" }).selectOption({ label: "Large · over 60 cm" });
  await button(page, "Vehicle Car, taxi or van").click();
  const choices = page.getByRole("dialog", { name: "Vehicle" });
  await expect(choices.getByRole("checkbox", { name: "Motorbike" })).toBeDisabled();
  await choices.getByRole("checkbox", { name: "Taxi", exact: true }).check();
  await button(choices, "Done").click();
  const id = await createOrder(page);
  await expect(page.getByRole("main")).toContainText("Taxi");

  const { assign, driver } = await chooseDriver(page, id);
  await expect(assign.getByText("No driver with the right vehicle")).toBeVisible();
  // The outside carrier uses its own vehicles.
  await driver.selectOption("carrier");
  await button(assign, "Save assignment").click();
  await expect(assign).toBeHidden();
});

test("a heavy box needs a car, a taxi or a van, until its weight is corrected", async ({ page }) => {
  await start(page, "Sameer");
  await page.goto("/shop/new");
  await goToStep(page, "Parcel");
  await field(page, "Weight").fill("9");
  await expect(button(page, "Vehicle Car, taxi or van")).toBeVisible();
  await field(page, "Weight").fill("0.9");
  await expect(button(page, "Vehicle Any")).toBeVisible();
  const id = await createOrder(page);
  await expect(page.getByRole("main")).not.toContainText("Car, taxi or van");

  await page.goto("/shop/shipments/" + id + "/edit");
  await field(page, "Weight").fill("9");
  await button(page, "Save changes").click();
  await expect(page).toHaveURL("/shop/shipments/" + id);
  await unfold(page);
  await expect(page.getByRole("definition").filter({ hasText: "Car, taxi or van" })).toBeVisible();
  // The limit came from the box, so it goes when the weight does.
  await page.goto("/shop/shipments/" + id + "/edit");
  await field(page, "Weight").fill("0.9");
  const handling = page.locator("details:not([open]) > summary").filter({ hasText: "Pickup & handling" });
  if (await handling.isVisible()) await handling.click();
  await expect(button(page, "Vehicle Any")).toBeVisible();
});

test("staff set what a driver drives", async ({ page }) => {
  await start(page, "Rami");
  await page.goto("/office/users?user=u-driver-2");
  await expect(page.getByRole("definition").filter({ hasText: "Car · Skoda Fabia" })).toBeVisible();
  await button(page, "Change vehicle").click();
  await page.getByRole("combobox", { name: "Vehicle" }).selectOption({ label: "Bicycle" });
  await expect(field(page, "Plate Optional")).toBeHidden();
  await button(page, "Save").click();
  await expect(page.getByRole("definition").filter({ hasText: /^Bicycle$/ })).toBeVisible();

  await page.goto("/office/users?user=new");
  await expect(page.getByRole("combobox", { name: "Vehicle" })).toBeHidden();
  await page.getByRole("checkbox", { name: "Driver" }).check();
  await page.getByRole("combobox", { name: "Vehicle" }).selectOption({ label: "Taxi" });
  await expect(field(page, "Plate Optional")).toBeVisible();
});

test("a parcel typed before vehicles existed still opens", async ({ page }) => {
  await start(page, "Sameer");
  await page.goto("/shop/new");
  await field(page, "Buyer name").fill("Half typed");
  await page.evaluate(() => {
    const key = Object.keys(sessionStorage).find(name => name.startsWith("abulogi.draft."))!;
    const draft = JSON.parse(sessionStorage.getItem(key)!);
    delete draft.fields.vehicles;
    delete draft.fields.fragile;
    sessionStorage.setItem(key, JSON.stringify(draft));
  });
  await page.reload();
  await expect(field(page, "Buyer name")).toHaveValue("Half typed");
  await goToStep(page, "Parcel");
  await expect(button(page, "Vehicle Any")).toBeVisible();
  await expect(page.getByRole("switch", { name: "Fragile" })).not.toBeChecked();
  await createOrder(page);
  await unfold(page);
  await expect(page.getByRole("main")).not.toContainText("Vehicle");
});
