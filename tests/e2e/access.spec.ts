import { expect, test } from "@playwright/test";
import { buyerLink, offlineTiles, start, stop, switchPerson, trackingNumber, unfold } from "./helpers";

test("a private shipment URL does not cross shops", async ({ page }) => {
  const path = "/shop/shipments/ABU-1023";
  await start(page, "Omar");
  await page.goto(path);
  await unfold(page);
  await expect(page.getByText("INV-223", { exact: true })).toBeVisible();
  await switchPerson(page, "Sameer");
  await page.goto(path);
  await expect(page.getByRole("heading", { name: "Parcel not found" })).toBeVisible();
  await expect(page.getByRole("main")).not.toContainText(/INV-223|56 ?900 ?0123|بطارية متنقلة|ABU-1023/);
});

test("a driver cannot open the office", async ({ page }) => {
  await start(page, "Karam");
  await page.goto("/office");
  await expect(page.getByRole("heading", { name: "You don’t have access to this page" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Settlements" })).toHaveCount(0);
});

test("Karam cannot open Dana’s stop or collect from it", async ({ page }) => {
  await start(page, "Dana");
  await stop(page, "ABU-1021");
  await expect(page.getByRole("link", { name: "Complete delivery" })).toBeVisible();
  await switchPerson(page, "Karam");
  for (const suffix of ["", "/complete"]) {
    await page.goto("/driver/stops/ABU-1021" + suffix);
    await expect(page.getByRole("heading", { name: "Stop not found" })).toBeVisible();
    await expect(page.getByRole("main")).not.toContainText(/ABU-1021|56 ?900 ?0121|₪105|Wasla/);
    await expect(page.getByRole("link", { name: "Call" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: /^(Message|Call)$/ })).toHaveCount(0);
    await expect(page.getByRole("textbox", { name: "Amount collected" })).toHaveCount(0);
  }
});

test("private deep links redirect a signed-out visitor to sign-in", async ({ page }) => {
  for (const path of ["/shop/shipments/ABU-1031", "/dispatch", "/driver/shift", "/office/settlements"]) {
    await page.goto(path);
    await expect(page).toHaveURL("/sign-in");
    await expect(page.getByRole("heading", { name: "Sign in to AbuLogi" })).toBeVisible();
  }
});

test("changing one character of a private buyer link reveals no order data", async ({ page, context }) => {
  await start(page, "Hala");
  const path = await buyerLink(page);
  const buyer = await context.newPage();
  await offlineTiles(buyer);
  await buyer.goto(path);
  await expect(buyer.getByText(trackingNumber)).toBeVisible();
  await buyer.goto(path.slice(0, -1) + (path.endsWith("0") ? "1" : "0"));
  await expect(buyer.getByRole("heading", { name: "This link won’t open" })).toBeVisible();
  await expect(buyer.getByRole("main")).toHaveText(
    /^(?:العربية\s*)?This link won’t open\s*Check the link or ask the shop for a new one\.\s*Prototype: a parcel opens only in the browser that created it\.$/,
  );
  await expect(buyer.getByRole("link")).toHaveCount(0);
});
