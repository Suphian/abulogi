import { expect, test, type Page } from "@playwright/test";
import { assign, button, buyerLink, deliver, field, offlineTiles, start, stop, switchPerson } from "./helpers";

// The sample people's own numbers. The other side must never get them.
const kareem = "0569000123", jamal = "0569000120", karam = "0599000004", dana = "0599000005";

const driverCard = (page: Page) => page.getByRole("region", { name: "Your driver" });

/** Looks through text, links, labels and closed dialogs. */
async function hides(page: Page, ...numbers: string[]) {
  const html = (await page.content()).replace(/[\s-]/g, "");
  // Without the leading zero, so an international number is caught too.
  for (const number of numbers) expect(html).not.toContain(number.slice(1));
}

async function write(page: Page, text: string) {
  const chat = page.getByRole("dialog");
  await field(chat, "Write a message").fill(text);
  await button(chat, "Send").click();
  await expect(chat.getByRole("log")).toContainText(text);
}

/** Call shows AbuLogi's own number, says it's pretend and dials nothing. Returns this person's code. */
async function checkCall(page: Page, name: string) {
  await button(page, "Call").click();
  const sheet = page.getByRole("dialog", { name: "Call " + name });
  await expect(sheet.getByText("+00000000000", { exact: true })).toBeVisible();
  await expect(sheet).toContainText("Both your numbers stay private.");
  await expect(sheet).toContainText("Simulated call");
  await expect(sheet.getByRole("link")).toHaveCount(0);
  const code = await sheet.getByText(/^\d{5} \d{5}$/).innerText();
  await button(sheet, "Close").click();
  await expect(sheet).toBeHidden();
  return code;
}

test("a recipient reaches their driver, and starts fresh with the next one after a cancelled pickup", async ({ page, context }) => {
  test.setTimeout(90_000);
  const id = "ABU-1023";
  const office = await context.newPage();
  const buyer = await context.newPage();
  for (const tab of [page, office, buyer]) await offlineTiles(tab);

  await start(office, "Hala");
  await buyer.goto(await buyerLink(office));
  const card = driverCard(buyer);
  await expect(card).toContainText("Dana");
  await expect(card).toContainText("DEMO-02");
  const codes = [await checkCall(buyer, "Dana")];
  await button(card, "Message").click();
  await write(buyer, "Can you come after 12?");
  await hides(buyer, dana, karam);

  // Dana sees it in her list and on the stop, and answers with one tap.
  await start(page, "Dana");
  await expect(button(page, "1 new message · Kareem")).toBeVisible();
  await hides(page, kareem);
  await stop(page, id);
  codes.push(await checkCall(page, "Kareem"));
  await page.getByRole("button", { name: /^1 new message.*Can you come after 12/ }).click();
  await button(page.getByRole("dialog"), "Running 30 min late").click();
  await expect(page.getByRole("log")).toContainText("Running 30 min late");
  await button(page.getByRole("dialog"), "Close").click();
  await expect(page.getByRole("button", { name: /new message/ })).toHaveCount(0);
  await expect(button(page, "Message")).toBeFocused();
  await expect(buyer.getByRole("log")).toContainText("Running 30 min late");
  await hides(page, kareem);

  // Dana cancels while the recipient still has the chat open. It ends for both of them.
  if (await page.evaluate(() => matchMedia("(width < 64rem)").matches)) {
    await page.getByText("More actions", { exact: true }).click();
  }
  await button(page, "Cancel pickup").click();
  await button(page.getByRole("dialog", { name: "Cancel pickup?" }), "Cancel pickup").click();
  await expect(page).toHaveURL("/driver");
  await expect(buyer.getByRole("dialog")).toHaveCount(0);
  await expect(card).toHaveCount(0);
  await expect(button(buyer, "Call")).toHaveCount(0);
  await buyer.getByText("Help & feedback").click();
  await expect(button(buyer, "Chat with the shop")).toBeVisible();
  await page.goto("/driver/stops/" + id);
  await expect(page.getByRole("main")).toContainText("Stop not found");
  await expect(page.getByRole("main")).not.toContainText("Kareem");
  await page.goto("/messages?chat=inbox");
  await expect(page.getByRole("listitem").first()).toBeVisible();
  await expect(page.getByRole("main")).not.toContainText(id);

  // Karam gets it next. He and the recipient have an empty chat and new codes.
  await assign(office, "Karam");
  await expect(card).toContainText("Karam");
  await expect(card).toContainText("DEMO-01");
  codes.push(await checkCall(buyer, "Karam"));
  await button(card, "Message").click();
  await expect(buyer.getByRole("log")).toHaveText("Start a conversation");

  await switchPerson(office, "Karam");
  await stop(office, id);
  codes.push(await checkCall(office, "Kareem"));
  expect(new Set(codes).size).toBe(4);
  await button(office, "Message").click();
  await expect(office.getByRole("log")).toHaveText("Start a conversation");
  await write(office, "I have your parcel now");
  await expect(buyer.getByRole("log")).toContainText("I have your parcel now");
  await expect(buyer.getByRole("log")).not.toContainText("Can you come after 12?");
  await hides(buyer, dana, karam);
  await hides(office, kareem);

  // Dispatch takes it back while both of them still have the chat open.
  await switchPerson(page, "Hala");
  await page.goto("/dispatch/parcels/" + id);
  await button(page, "Cancel pickup").click();
  await button(page.getByRole("dialog", { name: "Cancel pickup" }), "Cancel pickup").click();
  await expect(office.getByRole("dialog")).toHaveCount(0);
  await expect(office.getByRole("main")).not.toContainText("Kareem");
  await expect(buyer.getByRole("dialog")).toHaveCount(0);
  await expect(card).toHaveCount(0);
});

test("after delivery both sides can read the chat and nobody can write or call", async ({ page, context }) => {
  test.setTimeout(90_000);
  const id = "ABU-1020";
  await offlineTiles(page);
  await start(page, "Hala");
  await page.goto("/dispatch/parcels/" + id);
  const link = await page.getByRole("link", { name: "Open buyer page" }).getAttribute("href");
  const buyer = await context.newPage();
  await offlineTiles(buyer);
  await buyer.goto(link!);
  const card = driverCard(buyer);
  await button(card, "Message").click();
  await write(buyer, "The blue door");

  await switchPerson(page, "Karam");
  await stop(page, id);
  await expect(page.getByRole("main")).toContainText("Jamal");
  await deliver(page, 230, "CHAT-1");

  // The recipient still has the chat open.
  const theirs = buyer.getByRole("dialog");
  await expect(theirs).toContainText("This chat has ended");
  await expect(theirs.getByRole("log")).toContainText("The blue door");
  await expect(theirs.getByRole("textbox")).toHaveCount(0);
  await button(theirs, "Close").click();
  await expect(button(card, "Messages")).toBeVisible();
  await expect(button(buyer, "Call")).toHaveCount(0);
  await buyer.getByText("Help & feedback").click();
  await expect(button(buyer, "Chat with the shop")).toBeVisible();
  await expect(button(buyer, "Message support")).toBeVisible();

  await stop(page, id);
  await expect(page.getByRole("main")).not.toContainText("Jamal");
  await expect(button(page, "Call")).toHaveCount(0);
  await button(page, "Messages").click();
  const mine = page.getByRole("dialog");
  await expect(mine).toContainText("This chat has ended");
  await expect(mine).not.toContainText("Jamal");
  await expect(mine.getByRole("log")).toContainText("The blue door");
  await expect(mine.getByRole("textbox")).toHaveCount(0);
  await expect(button(mine, "On my way")).toHaveCount(0);
  await hides(page, jamal);
  await hides(buyer, karam);
});
