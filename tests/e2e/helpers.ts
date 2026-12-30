import { expect, type Locator, type Page } from "@playwright/test";
import { stateKey } from "../../src/data/storage";

export type Language = "en" | "ar";

const people = {
  Sameer: ["سمير", "/shop"],
  Omar: ["عمر", "/shop"],
  Hala: ["هالة", "/dispatch"],
  Karam: ["كرم", "/driver"],
  Dana: ["دانا", "/driver"],
  Tariq: ["طارق", "/driver"],
  Yazan: ["يزن", "/office/money"],
  Maha: ["مها", "/office/settlements"],
  Rami: ["رامي", "/office/users"],
  Nour: ["نور", "/dispatch"],
} as const;

export type Person = keyof typeof people;

/** Give the two busy sample drivers enough time to take new jobs, and leave the free one out of it. */
export async function wholeDay(page: Page) {
  await page.evaluate(key => {
    const state = JSON.parse(localStorage.getItem(key)!);
    for (const p of state.parcels) if (p.window) p.window.to = "22:00";
    for (const user of state.users) if (user.id === "u-driver-3") user.maxStops = 0;
    localStorage.setItem(key, JSON.stringify(state));
  }, stateKey);
  await page.reload();
}

// WebKit on Windows cannot verify the public tile server's certificate.
// Give MapLibre empty vector tiles so the app can draw its own route fallback.
// Keep console and page errors unfiltered, including errors from the map.
export async function offlineTiles(page: Page) {
  await page.route("https://tiles.openfreemap.org/**", route => {
    const headers = { "Access-Control-Allow-Origin": "*" };
    if (new URL(route.request().url()).pathname === "/planet") {
      return route.fulfill({ headers, json: {
        tilejson: "3.0.0", tiles: ["https://tiles.openfreemap.org/test/{z}/{x}/{y}.pbf"],
      } });
    }
    return route.fulfill({ headers, contentType: "application/x-protobuf", body: Buffer.alloc(0) });
  });
}

// An empty file counts as no map at all. One empty layer lets the map draw, so a test can move it.
export async function blankMap(page: Page) {
  await offlineTiles(page);
  await page.route("https://tiles.openfreemap.org/test/**", route => route.fulfill({
    headers: { "Access-Control-Allow-Origin": "*" }, contentType: "application/x-protobuf",
    body: Buffer.from([0x1a, 8, 0x0a, 1, 0x78, 0x28, 0x80, 0x20, 0x78, 2]),
  }));
}

/** How every page writes a tracking number. */
export const trackingNumber = /^\d{4} \d{4} \d{4}$/;

export function button(scope: Page | Locator, name: string | RegExp) {
  return scope.getByRole("button", { name, exact: typeof name === "string" });
}

export function field(scope: Page | Locator, name: string) {
  // A text field with suggestions is a combobox.
  return scope.getByRole("textbox", { name, exact: true }).or(scope.getByRole("combobox", { name, exact: true }));
}

const menuName = /^(Menu|القائمة)$/;

export async function openPhoneMenu(page: Page) {
  await button(page.locator(".ui-phone-brand"), menuName).click();
  const menu = page.getByRole("dialog", { name: menuName });
  await expect(menu).toBeVisible();
  return menu;
}

export async function chooseLanguage(page: Page, language: Language) {
  const toggle = language === "ar" ? "العربية" : "English";
  const other = language === "ar" ? "English" : "العربية";
  const menu = button(page.locator(".ui-phone-brand"), menuName);
  await expect(button(page, /^(English|العربية)$/).or(menu)).toBeVisible();
  const sheet = await menu.isVisible() ? await openPhoneMenu(page) : null;
  if (await button(page, toggle).isVisible()) await button(page, toggle).click();
  await expect(button(page, other)).toBeVisible();
  if (sheet) await button(sheet, /^(Close|إغلاق)$/).click();
}

async function choosePerson(page: Page, scope: Locator, person: Person, language: Language) {
  const [arabic, home] = people[person];
  const name = language === "en" ? person : arabic;
  await button(scope, new RegExp("^" + name + "\\s")).click();
  await expect(page).toHaveURL(home);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
}

// Playwright gives each test an empty browser context. The first visit seeds
// the real demo, and subsequent person changes keep the same tab and orders.
export async function start(page: Page, person?: Person, language: Language = "en") {
  await page.goto("/sign-in");
  await chooseLanguage(page, language);
  if (person) {
    const home = people[person][1];
    const platform = home === "/shop" ? ["Merchant", "التاجر"]
      : home === "/driver" ? ["Driver", "السائق"] : ["Internal staff", "فريق الشركة"];
    await button(page, platform[language === "en" ? 0 : 1]).click();
    await choosePerson(page, page.getByRole("dialog"), person, language);
  }
}

export async function openDriverLocation(page: Page) {
  await page.goto("/driver?view=deliveries");
  await button(page, "Trip options").click();
  await page.getByRole("menuitem", { name: "Location", exact: true }).click();
}

export async function switchPerson(page: Page, person: Person) {
  // The command palette exposes the same switcher on phones and desktops.
  await page.keyboard.press("Control+k");
  await page.getByRole("option", { name: "Switch person" }).click();
  const dialog = page.getByRole("dialog", { name: "Switch person" });
  await choosePerson(page, dialog, person, "en");
  await expect(dialog).toBeHidden();
}

// Secondary details are folded. Open them all to read what is inside.
export async function unfold(page: Page) {
  const folds = page.getByRole("main").locator("details");
  await expect(folds.first()).toBeVisible();
  for (const fold of await folds.all()) {
    if (await fold.getAttribute("open") === null) await fold.locator("summary").first().click();
  }
}

// Phone numbers painted without their end, or split over two lines. The page's own words look right in both cases.
export function brokenNumbers(page: Page) {
  return page.evaluate(async () => {
    await document.fonts.ready;
    const broken: string[] = [];
    const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let text = texts.nextNode(); text; text = texts.nextNode()) {
      if (!/\+\d{3} \d/.test(text.nodeValue!)) continue;
      const range = document.createRange();
      range.selectNodeContents(text);
      const lines = Array.from(range.getClientRects());
      const edges: DOMRect[] = [];
      for (let box = text.parentElement; box; box = box.parentElement) {
        if (/hidden|clip/.test(getComputedStyle(box).overflowX)) edges.push(box.getBoundingClientRect());
      }
      // Words that are only for screen readers sit in a box of one pixel.
      if (edges.some(edge => edge.width <= 1)) continue;
      const cut = lines.some(line => edges.some(edge => line.left < edge.left - 1 || line.right > edge.right + 1));
      if (cut || lines.some(line => Math.abs(line.top - lines[0].top) > 1)) broken.push(text.nodeValue!);
    }
    return broken;
  });
}

// Use Hebron centre for the sample order. A pasted pin also works when the map is offline.
export async function pinAddress(page: Page, link = "31.5326, 35.0998", name: "Deliver to" | "Pick up from" = "Deliver to") {
  const place = page.getByRole("main").getByRole("group", { name, exact: true });
  await button(place, /^(Pin this location|Change)$/).click();
  const map = page.getByRole("dialog", { name, exact: true });
  await field(map, "Or paste a map link").fill(link);
  await button(map, "Confirm location").click();
  await expect(map).toHaveCount(0);
  await expect(place.getByRole("status").filter({ hasText: "Pinned" })).toHaveCount(1);
  await expect(button(place, "Change")).toBeVisible();
}

export async function goToStep(page: Page, step: "Route" | "Parcel" | "Payment") {
  const ar = { Route: "المسار", Parcel: "الطرد", Payment: "الدفع" };
  const control = button(page.getByRole("main"), new RegExp(`^(${step}|${ar[step]})$`));
  await control.click();
  await expect(control).toHaveAttribute("aria-current", "step");
}

// Everything a merchant has to fill in. The invoice number is not part of it.
export async function fillOrder(page: Page) {
  await offlineTiles(page);
  await page.goto("/shop/new");
  await field(page, "Buyer name").fill("Test Buyer");
  await field(page, "Buyer phone").fill("0569000999");
  await pinAddress(page);
  await button(page, "Continue").click();
  await field(page, "Weight").fill("0.9");
  await button(page, "Continue").click();
  await expect(page.getByRole("radio", { name: "Payment on delivery" })).toBeChecked();
  await field(page, "Item price").fill("150");
}

export async function createOrder(page: Page, submit: "click" | "doubleClick" | "doubleTap" = "click") {
  await fillOrder(page);
  const invoice = await page.getByText(/^INV-\d+$/).innerText();
  const create = button(page, "Create parcel");
  if (submit === "doubleTap") {
    // Tap the same spot twice, even if the first tap disables the button.
    await create.tap({ trial: true });
    const box = await create.boundingBox();
    if (!box) throw new Error("Create parcel is missing");
    const tap = () => page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    await tap();
    await tap();
  } else if (submit === "doubleClick") await create.dblclick();
  else await create.click();
  await expect(page).toHaveURL(/\/shop\/shipments\/ABU-\d+$/);
  const id = new URL(page.url()).pathname.split("/").pop()!;
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(id);
  await unfold(page);
  await expect(page.getByText(invoice, { exact: true })).toBeVisible();
  return id;
}

export async function assign(page: Page, driver: "Karam" | "Dana") {
  await expect(page.getByRole("main")).toContainText("Finding a driver");
  await button(page, "Assign a driver").click();
  const dialog = page.getByRole("dialog", { name: "Assign" });
  await dialog.getByRole("combobox", { name: "Driver or carrier" }).selectOption(driver === "Karam" ? "u-driver-1" : "u-driver-2");
  await button(dialog, "Save assignment").click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("link", { name: new RegExp("^Driver " + driver) })).toBeVisible();
  await expect(page.getByRole("main")).toContainText("Pickup confirmed");
}

export async function stop(page: Page, id: string) {
  await page.goto("/driver/stops/" + id);
  await expect(page.getByRole("main").getByText(id, { exact: true })).toBeVisible();
}

async function sign(page: Page) {
  const pad = page.getByRole("img", { name: "Signature" });
  await pad.scrollIntoViewIfNeeded();
  const box = await pad.boundingBox();
  if (!box) throw new Error("The signature pad is missing");
  const move = (x: number, y: number) => page.mouse.move(box.x + x * box.width, box.y + y * box.height);
  await move(0.15, 0.65);
  await page.mouse.down();
  await move(0.32, 0.2);
  await move(0.42, 0.7);
  await move(0.55, 0.4);
  await move(0.8, 0.55);
  await page.mouse.up();
  await expect(button(page, "Clear")).toBeEnabled();
}

export async function deliver(page: Page, due: number, receipt: string, paid = due, method: "Cash" | "Electronic" = "Cash") {
  await page.getByRole("link", { name: "Complete delivery" }).click();
  await page.waitForURL(/\/complete$/);
  await expect(page.getByRole("main").getByText("₪" + due, { exact: true })).toBeVisible();
  await expect(page.getByRole("radio", { name: "Cash" })).toBeChecked();
  if (method === "Electronic") await page.getByRole("radio", { name: /^Electronic/ }).check();
  await field(page, "Amount collected").fill(String(paid));
  if (paid < due) await field(page, "Why only part?").fill("Buyer will pay the balance later");
  await field(page, "Receipt number").fill(receipt);
  await field(page, "Signed by").fill("Test Buyer");
  await sign(page);
  await button(page, "Finish delivery").click();
  await expect(page.getByRole("heading", { name: "Delivered", exact: true })).toBeVisible();
}

export async function endShift(page: Page) {
  const held = page.getByRole("checkbox", { name: /^I have ABU-/ });
  if (await held.count()) {
    for (const checkbox of await held.all()) await checkbox.check();
    await field(page, "Why are you keeping these parcels?").fill("Next shift delivery");
  }
  await button(page, "End shift").click();
  await button(page.getByRole("dialog"), "End shift").click();
  await expect(page.getByText("Shift ended", { exact: true })).toBeVisible();
}

// Take a live link from Dispatch. Opening it in a separate tab keeps the
// buyer signed out while sharing the same browser's sample parcels.
export async function buyerLink(page: Page) {
  await page.goto("/dispatch/parcels/ABU-1023");
  const link = page.getByRole("link", { name: /^(Open buyer page|فتح صفحة المستلم)$/ });
  await expect(link).toHaveAttribute("href", /^\/b\/.+/);
  return (await link.getAttribute("href"))!;
}
