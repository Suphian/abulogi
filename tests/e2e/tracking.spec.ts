import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { stateKey } from "../../src/data/storage";
import {
  assign, button, buyerLink, createOrder, deliver, field, goToStep, start, stop, switchPerson, trackingNumber, type Person,
} from "./helpers";

// 10:00 in Hebron, so an immediate pickup has a 10:00–13:00 window.
const morning = new Date("2026-12-27T08:00:00Z");
const note = "Prototype: a parcel opens only in the browser that created it.";

const numberOn = (page: Page) => page.getByRole("link", { name: trackingNumber });
const status = (page: Page, name: string) => page.getByRole("heading", { level: 2, name, exact: true });

/** A sample parcel's number, as its recipient would have it. */
async function sampleNumber(page: Page, id: string) {
  return page.evaluate(({ id, stateKey }) => JSON.parse(localStorage.getItem(stateKey)!)
    .parcels.find((p: { id: string }) => p.id === id).trackingNumber as string, { id, stateKey });
}

/** Someone with no account, in their own tab. Sign-in is per tab, the sample data is shared. */
async function visitor(context: BrowserContext, path: string) {
  const page = await context.newPage();
  await page.goto(path);
  return page;
}

const contact = (page: Page) => page.getByRole("dialog", { name: "Contact driver" });

/** The pretend code, on the screen of whoever asked for it. */
async function getCode(page: Page, label = "Get code") {
  await button(contact(page), label).click();
  return contact(page).getByText(/^\d{6}$/).innerText();
}

async function enterCode(page: Page, code: string) {
  await field(contact(page), "6-digit code").fill(code);
  await button(contact(page), "Continue").click();
}

/** As long as the real one, and never right. */
const wrong = (code: string) => code.replace(/\d/g, digit => String((Number(digit) + 1) % 10));

test("a shop sends tracking, and the recipient follows the parcel and reaches the driver", async ({ page, context }) => {
  test.setTimeout(180_000);
  await page.clock.setFixedTime(morning);
  // Safari does not let a test read the clipboard, so keep what the page copies.
  await page.addInitScript(() => Object.defineProperty(navigator, "clipboard", {
    value: { writeText: async (text: string) => { document.documentElement.dataset.copied = text; } },
  }));

  const id = await test.step("Sameer creates a parcel with the switch on", async () => {
    await start(page, "Sameer");
    await page.goto("/shop/new");
    await goToStep(page, "Payment");
    await expect(page.getByRole("switch", { name: "Send tracking" })).toBeChecked();
    return createOrder(page);
  });
  const shown = (await numberOn(page).textContent())!;
  const number = shown.replaceAll(" ", "");
  await expect(page.getByText("Pretend: sent by text message")).toBeVisible();
  await button(page, "Copy link").click();
  await expect(page.locator("html")).toHaveAttribute("data-copied", new URL("/track/" + number, page.url()).href);

  const staff = await visitor(context, "/sign-in");
  await test.step("Messages has it, marked as simulated, with a link to the private page", async () => {
    await start(staff, "Hala");
    await staff.goto("/messages");
    await expect(staff.getByText("Simulated messages").first()).toBeVisible();
    await button(staff, /Track your parcel from Khutwa Shoes/).click();
    await expect(staff.getByText("Track your parcel from Khutwa Shoes: " + shown).last()).toBeVisible();
    await expect(staff.getByRole("link", { name: /^http.*\/b\/\w+$/ })).toBeVisible();
  });

  const recipient = await visitor(context, "/sign-in");
  await test.step("the number opens the public page, however it is typed", async () => {
    await recipient.getByRole("link", { name: "Track a parcel", exact: true }).click();
    const arabic = number.replace(/\d/g, digit => "٠١٢٣٤٥٦٧٨٩"[Number(digit)]);
    await field(recipient, "Tracking number").fill(` ${arabic.slice(0, 3)} - ${arabic.slice(3)} `);
    await button(recipient, "Track").click();
    await expect(recipient).toHaveURL("/track/" + number);
    await expect(status(recipient, "Finding a driver")).toBeVisible();
    const main = recipient.getByRole("main");
    await expect(main).toContainText("Khutwa Shoes");
    await expect(main).toContainText("DestinationHebron");
    await expect(button(recipient, "Contact driver")).toHaveCount(0);
    for (const secret of [id, "Test Buyer", "0569000999", "31.5326", "35.0998", "0.9 kg", "₪", "/b/"]) {
      expect(await main.innerHTML(), secret).not.toContain(secret);
    }
  });

  await test.step("the page follows dispatch and the driver without a reload", async () => {
    await staff.goto("/dispatch/parcels/" + id);
    await assign(staff, "Karam");
    await expect(status(recipient, "Pickup confirmed")).toBeVisible();
    await expect(recipient.getByRole("main")).toContainText("10:00–13:00");
    await switchPerson(staff, "Karam");
    await stop(staff, id);
    await button(staff, "Picked up").click();
    await expect(status(recipient, "Picked up")).toBeVisible();
    await expect(recipient.getByRole("main")).toContainText("With the driver");
    await button(staff, "Start delivery").click();
    await expect(status(recipient, "On the way")).toBeVisible();
    await expect(recipient.getByRole("main")).not.toContainText("Karam");
  });

  await test.step("a code sent to the recipient opens the private page", async () => {
    await button(recipient, "Contact driver").click();
    await expect(contact(recipient)).toContainText("Only the recipient can contact the driver.");
    await expect(contact(recipient)).not.toContainText("+970");
    const code = await getCode(recipient);
    await expect(contact(recipient)).toContainText("Text message to +970 •• ••• ••99");
    await expect(contact(recipient)).toContainText("Pretend: no message is sent");
    await enterCode(recipient, wrong(code));
    await expect(contact(recipient)).toContainText("That code didn’t match. Try again.");
    await enterCode(recipient, code.replace(/\d/g, digit => "٠١٢٣٤٥٦٧٨٩"[Number(digit)]));
    await expect(recipient).toHaveURL(/\/b\/\w+$/);
    await expect(recipient.getByRole("main").getByText(shown, { exact: true }).filter({ visible: true })).toBeVisible();
    await expect(recipient.getByRole("main")).not.toContainText("Running shoes");
  });

  await test.step("the shop's own number link shows the delivery", async () => {
    await deliver(staff, 170, "TRACK-170");
    await numberOn(page).click();
    await expect(page).toHaveURL("/track/" + number);
    await expect(status(page, "Delivered")).toBeVisible();
    await expect(page.getByRole("main")).toContainText("Delivered in Hebron");
    await expect(button(page, "Contact driver")).toHaveCount(0);
  });
});

test("with the switch off nothing is sent, and the shop can send it itself later", async ({ page }) => {
  await page.clock.setFixedTime(morning);
  await start(page, "Sameer");
  await page.goto("/shop/new");
  await goToStep(page, "Payment");
  const toggle = page.getByRole("switch", { name: "Send tracking" });
  await toggle.click();
  // The choice is kept with the draft, even when nothing else was typed. The next parcel starts with it on.
  await page.reload();
  await expect(button(page, "Route")).toHaveAttribute("aria-current", "step");
  await goToStep(page, "Payment");
  await expect(toggle).not.toBeChecked();
  const id = await createOrder(page);
  await page.goto("/shop/new");
  await goToStep(page, "Payment");
  await expect(toggle).toBeChecked();
  await page.goto("/shop/shipments/" + id);
  if (await page.evaluate(() => matchMedia("(width < 64rem)").matches)) {
    await page.getByText("Share tracking", { exact: true }).click();
  }
  const shown = (await numberOn(page).textContent())!;
  const address = new URL("/track/" + shown.replaceAll(" ", ""), page.url()).href;
  await expect(page.getByText("Pretend: sent by")).toHaveCount(0);

  await button(page, "Send").click();
  const dialog = page.getByRole("dialog", { name: "Send tracking" });
  await expect(dialog.getByText("Nothing is sent until you press send there.")).toBeVisible();
  await expect(dialog.getByText(note)).toBeVisible();
  for (const [language, opening] of [["English", "Track your parcel from Khutwa Shoes: " + shown], ["العربية", "تتبّع طردك من أحذية خطوة: \u2066" + shown]]) {
    await button(dialog, language).click();
    for (const [app, to] of [["WhatsApp", "https://wa.me/970569000999?text="], ["Text message", "sms:+970569000999?&body="], ["Email", "mailto:?subject="]]) {
      const href = (await dialog.getByRole("link", { name: app }).getAttribute("href"))!;
      expect(href.startsWith(to), href).toBe(true);
      expect(decodeURIComponent(href)).toContain(opening);
      // The public page. A shop never gets the private one.
      expect(decodeURIComponent(href).split("\n").pop()).toBe(address);
    }
  }
  expect(await page.locator("body").innerHTML()).not.toContain("/b/");

  await page.keyboard.press("Escape");
  await switchPerson(page, "Hala");
  await page.goto("/messages");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByText(/Track your parcel/)).toHaveCount(0);
});

test("a wrong number, a cancelled parcel and a returned one each get a plain answer", async ({ page, context }) => {
  await page.clock.setFixedTime(morning);
  await start(page, "Sameer");
  const id = await createOrder(page);
  const number = (await numberOn(page).textContent())!;

  const guest = await visitor(context, "/track");
  await field(guest, "Tracking number").fill("1111 2222 3333");
  await button(guest, "Track").click();
  await expect(guest.getByText("We can’t find this number. Check it and try again.")).toBeVisible();
  await expect(guest.getByText(note)).toBeVisible();
  await field(guest, "Tracking number").fill(number);
  await expect(guest.getByText("We can’t find this number")).toHaveCount(0);
  await button(guest, "Track").click();
  await expect(status(guest, "Finding a driver")).toBeVisible();

  await page.goto("/shop/shipments/" + id);
  if (await page.evaluate(() => matchMedia("(width < 64rem)").matches)) {
    await button(page, "Parcel actions").click();
    await page.getByRole("menuitem", { name: "Cancel parcel" }).click();
  } else await button(page, "Cancel parcel").click();
  await field(page.getByRole("dialog"), "Reason").fill("Exchange");
  await button(page.getByRole("dialog"), "Cancel parcel").click();
  await expect(status(guest, "Cancelled")).toBeVisible();
  await expect(guest.getByText("This parcel won’t be delivered.")).toBeVisible();
  await expect(guest.getByRole("main")).not.toContainText("Exchange");

  await guest.goto("/track/" + await sampleNumber(guest, "ABU-1016"));
  await expect(status(guest, "Returned to shop")).toBeVisible();
  await expect(guest.getByText("This parcel won’t be delivered.")).toBeVisible();
});

test("a browser without the parcel explains why both links find nothing", async ({ page, browser }) => {
  await start(page, "Hala");
  const privatePath = await buyerLink(page);
  const publicPath = "/track/" + await sampleNumber(page, "ABU-1023");

  const elsewhere = await browser.newContext({ baseURL: new URL(page.url()).origin });
  const phone = await elsewhere.newPage();
  await phone.goto(privatePath);
  await expect(phone.getByRole("heading", { name: "This link won’t open" })).toBeVisible();
  await expect(phone.getByText(note)).toBeVisible();
  await phone.goto(publicPath);
  await expect(phone.getByRole("heading", { name: "Track a parcel" })).toBeVisible();
  await expect(phone.getByText("We can’t find this number. Check it and try again.")).toBeVisible();
  await expect(phone.getByText(note)).toBeVisible();
  await elsewhere.close();
});

test("five wrong codes mean a wait, and ten leave only the message and support", async ({ page }) => {
  await page.clock.install({ time: morning });
  await page.goto("/track");
  await expect(field(page, "Tracking number")).toBeVisible();
  await page.goto("/track/" + await sampleNumber(page, "ABU-1020"));
  await button(page, "Contact driver").click();
  const bad = wrong(await getCode(page));
  // An unfinished code does not use up a try.
  await enterCode(page, "012");
  await expect(contact(page)).toContainText("Enter all 6 digits.");
  for (let i = 0; i < 4; i++) {
    await enterCode(page, bad);
    await expect(contact(page)).toContainText("That code didn’t match. Try again.");
  }
  await enterCode(page, bad);
  await expect(contact(page)).toContainText("Five incorrect codes.");
  await page.reload();
  await button(page, "Contact driver").click();
  await expect(contact(page).getByText(/^Try again in [45]:\d\d$/)).toBeVisible();
  await expect(contact(page).getByRole("textbox")).toHaveCount(0);

  await page.clock.fastForward("05:00");
  const again = wrong(await getCode(page, "Resend code"));
  for (let i = 0; i < 5; i++) await enterCode(page, again);
  // Waiting does not open it again.
  for (const wait of ["00:00", "24:00:00"]) {
    await page.clock.fastForward(wait);
    await page.reload();
    await button(page, "Contact driver").click();
    await expect(contact(page)).toContainText("No more codes for this parcel");
    await expect(contact(page)).toContainText("Open the link in your message or contact support.");
    await expect(contact(page).getByRole("link", { name: "+970 59 900 0000" })).toBeVisible();
    await expect(contact(page).getByRole("textbox")).toHaveCount(0);
    await expect(button(contact(page), /code/i)).toHaveCount(0);
  }
});

test("the code shows only in the tab that asked, whoever else looks", async ({ page, context }) => {
  test.setTimeout(180_000);
  const looks: Partial<Record<Person, string[]>> = {
    Sameer: ["/shop/shipments/ABU-1020"], Karam: ["/driver/stops/ABU-1020"], Hala: ["/dispatch/parcels/ABU-1020"],
    Nour: ["/office/history", "/office/reports"], Rami: ["/office/history"], Yazan: ["/office/money"], Maha: ["/office/settlements"],
  };
  await page.clock.install({ time: morning });
  await start(page, "Sameer");
  const address = "/track/" + await sampleNumber(page, "ABU-1020");
  const recipient = await visitor(context, address);
  await button(recipient, "Contact driver").click();
  const code = await getCode(recipient);
  // Never as part of a longer number, such as a phone.
  const shown = new RegExp(`(?<!\\d)${code}(?!\\d)`);
  expect(await contact(recipient).innerText()).toMatch(shown);

  const other = await visitor(context, address);
  await button(other, "Contact driver").click();
  await expect(button(contact(other), /^New code in 0:\d\d$/)).toBeDisabled();
  expect(await other.locator("body").innerText()).not.toMatch(shown);

  for (const [person, paths] of Object.entries(looks)) {
    if (person !== "Sameer") await switchPerson(page, person as Person);
    for (const path of [...paths, "/messages"]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      expect(await page.locator("body").innerText(), `${person} ${path}`).not.toMatch(shown);
    }
  }
  expect(await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]))).not.toMatch(shown);

  // Asking in the other tab cancels it here.
  await page.clock.fastForward("00:30");
  await getCode(other);
  await expect(contact(recipient).getByRole("textbox")).toHaveCount(0);
  await expect(button(contact(recipient), /^New code in 0:\d\d$/)).toBeVisible();
});
