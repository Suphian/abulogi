import { createElement as h, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { parcelFor, type Actor, type AppState } from "@/domain";
import { scopeContacts } from "@/domain/contacts";
import { driverChatsFor } from "@/domain/driverChat";
import { admin, create, dispatch, driver, fixture, proof, receipt, shop, user } from "@/domain/fixtures";
import { localNumber } from "@/domain/phone";
import { LanguageProvider } from "@/i18n";
import { ToastProvider } from "@/ui";
import { StopDetail } from "../driver/StopScreen";
import { DriverCard } from "./DriverCard";

const id = "ABU-1";
let f: ReturnType<typeof fixture>;
let actor: Actor;
let full: boolean;
const recipient = () => ({ kind: "buyer", token: f.parcel().buyerToken } as const);

// Screens get a copy without the other side's details. They show the same with it as with all the data.
const state = (): AppState => full ? f.s : scopeContacts(f.s, actor, f.now);

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn() }) }));
vi.mock("@/data", () => ({
  useNow: () => f.now, useAppState: () => state(), useActor: () => actor, useRun: () => vi.fn(),
  useCurrentUser: () => f.s.users.find(u => u.id === driver), usePackagePhotos: () => ({ items: [], drafts: [] }),
}));

beforeEach(() => {
  f = fixture();
  f.out();
  full = false;
});

const render = (screen: ReactNode) => renderToStaticMarkup(h(LanguageProvider, null, h(ToastProvider, null, screen)));
const card = () => render(h(DriverCard));
const stop = () => render(h(StopDetail, { parcel: parcelFor(state(), actor, id)! }));
const text = (html: string) => html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
/** However a number is written: with a code, a zero or spaces. */
const shows = (html: string, phone: string) => html.replace(/[\s-]/g, "").includes(localNumber(phone)!.slice(1));

describe.each([["all the data", true], ["the copy behind each side's screens", false]])("with %s", (_, all) => {
  beforeEach(() => { full = all; });

  it("the recipient sees their driver, two buttons and the newest message", () => {
    f.run(driver, { type: "sendChat", contact: "recipient:" + id, text: "Which entrance?" });
    actor = recipient();
    const html = card();
    expect(text(html)).toMatch(/Karam Your driver Ford Transit · DEMO-01 Message Call .*1 new message Which entrance\?/);
    expect(html).not.toMatch(/href=|Example/);
    expect(shows(html, f.s.users.find(u => u.id === driver)!.phone!)).toBe(false);
    for (const secret of [driver, f.parcel().buyerToken]) expect(html).not.toContain(secret);
  });

  it("the driver sees the same two buttons on the stop, and no other way to the recipient", () => {
    f.run(recipient(), { type: "sendChat", contact: driverChatsFor(f.s, recipient())[0].key, text: "The blue door" });
    actor = user(driver);
    const html = stop();
    expect(text(html)).toMatch(/Safa Hebron Message Call Navigate .*1 new message The blue door/);
    expect(html).not.toMatch(/tel:|sms:|mailto:|wa\.me/);
    expect(shows(html, f.parcel().buyer.phone!)).toBe(false);
  });

  it("the driver sees the shop's business number at pickup, and not the recipient's", () => {
    f = fixture();
    f.run(shop, create);
    f.run(dispatch, { type: "assignParcels", parcelIds: [id], assignee: { kind: "driver", userId: driver } });
    actor = user(driver);
    const html = stop();
    expect(text(html)).toMatch(/Khutwa Shoes Call Navigate Safa Recipient Message Call/);
    expect(shows(html, f.s.shops.find(s => s.id === f.parcel().shopId)!.phone)).toBe(true);
    expect(shows(html, f.parcel().buyer.phone!)).toBe(false);
  });

  it("shows an area until the recipient shares the door, then retires the pin after delivery", () => {
    f = fixture();
    f.out({ ...create.draft, buyer: { ...create.draft.buyer, general: true, landmark: "" } });
    actor = user(driver);
    expect(text(stop())).toContain("Area map Delivery in Hebron Request location");
    expect(text(stop())).not.toContain("Navigate");
    f.run(driver, { type: "sendChat", contact: "recipient:" + id, requestLocation: true, text: "" });
    expect(text(stop())).toContain("Waiting for a pin Ask again");
    actor = recipient();
    expect(text(card())).toContain("Can you share the exact delivery location?");
    expect(text(card())).toContain("Share exact location");
    const driverKey = driverChatsFor(state(), actor)[0].key;
    f.run(actor, { type: "buyerDirections", driverKey, mapPin: { lat: 31.53263, lng: 35.09983 } });
    expect(text(card())).toContain("Sent to driver Change location");
    actor = user(driver);
    expect(stop()).toContain("destination=31.53263%2C35.09983");
    expect(text(stop())).toContain("Delivery location shared");
    f.run(driver, { type: "readChat", contact: "recipient:" + id });
    expect(text(stop())).toContain("Location from recipient");
    f.run(driver, { type: "completeDelivery", parcelId: id, receipt, ...proof });
    expect(stop()).not.toMatch(/31\.53263|Request location|Location from recipient/);
    actor = recipient();
    expect(card()).not.toMatch(/Change location|Share exact location/);
  });

  it("both keep the messages and lose Call once the parcel is delivered", () => {
    f.run(driver, { type: "sendChat", contact: "recipient:" + id, text: "Which entrance?" });
    f.run(driver, { type: "completeDelivery", parcelId: id, receipt, ...proof });
    actor = recipient();
    expect(text(card())).toMatch(/Karam .*Messages/);
    expect(text(card())).not.toContain("Call");
    actor = user(driver);
    expect(text(stop())).toMatch(/Recipient Messages/);
    expect(text(stop())).not.toContain("Call");
  });
});

it("names the vehicle of a driver on foot, who has no plate", () => {
  f.run(admin, { type: "setVehicle", userId: driver, vehicle: { kind: "foot" } });
  actor = recipient();
  expect(text(card())).toMatch(/Karam Your driver On foot Message Call/);
});
