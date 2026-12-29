import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { signUpKey } from "@/data/storage";
import { createSeedState } from "@/domain";

const phone = "0599000097", email = "huda@example.test";
const hour = 60 * 60_000;
const now = Date.parse("2026-12-28T09:00:00Z");
let nextId = 0;
const { areas } = createSeedState({ now: () => new Date(now), newId: () => String(++nextId) });
const dura = { locality: { en: "Dura", ar: "دورا" } };
let values: Map<string, string>;

function fresh() {
  vi.resetModules();
  return import("./draft");
}

beforeEach(() => {
  values = new Map();
  vi.useFakeTimers({ now });
  vi.stubGlobal("window", { localStorage: {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
  } });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("which step opens", () => {
  it("carries on from the first question without an answer", async () => {
    const { confirm, openStep } = await fresh();
    const opens = (draft: Parameters<typeof openStep>[0], sent = false) => openStep(draft, null, now, sent);
    expect(opens({})).toBe("who");
    expect(opens({ kind: "merchant" })).toBe("phone");
    expect(opens({ kind: "driver", phone: "0599" })).toBe("phone");
    // A code that was sent before the page closed has to be asked for again.
    expect(opens({ kind: "merchant", phone })).toBe("phone");
    expect(opens({ kind: "merchant", phone }, true)).toBe("code");
    const confirmed = confirm({ phone }, phone, now);
    expect(opens(confirmed)).toBe("who");
    expect(opens({ ...confirmed, kind: "merchant", shopName: "Huda Books", name: "Huda", place: dura })).toBe("shop");
    expect(opens({ ...confirmed, kind: "driver", name: " " })).toBe("vehicle");
    expect(opens({ ...confirmed, kind: "driver", name: "Nabil" })).toBe("vehicle");
    expect(opens({ ...confirmed, kind: "driver", name: "Nabil", vehicle: "car" })).toBe("areas");
    expect(opens({ ...confirmed, kind: "driver", name: "Nabil", vehicle: "camel" as "car" })).toBe("vehicle");
  });

  it("goes back to any earlier step, but never past an open question", async () => {
    const { confirm, openStep } = await fresh();
    const driver = confirm({ kind: "driver", phone, name: "Nabil", vehicle: "van" }, phone, now);
    for (const step of ["who", "phone", "vehicle", "areas"]) expect(openStep(driver, step, now, false)).toBe(step);
    // A confirmed phone needs no second code, and a driver has no shop.
    expect(openStep(driver, "code", now, true)).toBe("areas");
    expect(openStep(driver, "shop", now, false)).toBe("areas");
    expect(openStep(driver, "nonsense", now, false)).toBe("areas");
    for (const step of ["code", "shop", "vehicle", "areas"]) {
      expect(openStep({}, step, now, false)).toBe("who");
      expect(openStep({ kind: "driver", phone }, step, now, false)).toBe("phone");
    }
  });

  it("asks for a new code after an hour, or for another phone", async () => {
    const { confirm, isConfirmed, openStep } = await fresh();
    const draft = confirm({ kind: "merchant", phone: "+970 599 000 097" }, phone, now);
    expect(openStep(draft, null, now + hour - 1, false)).toBe("shop");
    expect(openStep(draft, "shop", now + hour, false)).toBe("phone");
    expect(openStep({ ...draft, phone: "0599000098" }, "shop", now, false)).toBe("phone");
    expect(isConfirmed(draft, phone, now)).toBe(true);
    expect(isConfirmed(draft, email, now)).toBe(false);
    expect(isConfirmed(draft, null, now)).toBe(false);
  });
});

it("moves forward and back past what is already answered", async () => {
  const { confirm, stepAfter, stepBefore } = await fresh();
  const merchant = { kind: "merchant", phone } as const, driver = { kind: "driver", phone } as const;
  expect(stepAfter(merchant, "who", now)).toBe("phone");
  expect(stepAfter(merchant, "phone", now)).toBe("code");
  expect(stepAfter(merchant, "code", now)).toBe("shop");
  expect(stepAfter(confirm(merchant, phone, now), "who", now)).toBe("shop");
  expect(stepAfter(confirm(driver, phone, now), "phone", now)).toBe("vehicle");
  expect(stepAfter(confirm(driver, phone, now), "vehicle", now)).toBe("areas");
  expect(stepBefore(merchant, "shop")).toBe("phone");
  expect(stepBefore(driver, "areas")).toBe("vehicle");
  expect(stepBefore(driver, "vehicle")).toBe("phone");
  expect(stepBefore(driver, "code")).toBe("phone");
  expect(stepBefore(driver, "phone")).toBe("who");
  expect(stepBefore(driver, "who")).toBeUndefined();
});

describe("what was typed", () => {
  it("is still there after the page was closed", async () => {
    const { writeDraft } = await fresh();
    const typed = { kind: "merchant", phone: "0599 000", shopName: "Huda B",
      place: { ...dura, landmark: "Next to", at: { lat: 31.5, lng: 35.02 } } } as const;
    writeDraft(typed);
    const reopened = await fresh();
    expect(reopened.readDraft()).toEqual(typed);
    reopened.clearDraft();
    expect(values.has(signUpKey)).toBe(false);
    expect((await fresh()).readDraft()).toEqual({});
  });

  it.each([
    "not JSON", "null", "[]", '"text"', '{"kind":"owner"}', '{"kind":"customer"}', '{"phone":5}', '{"areaIds":"dura"}',
    '{"areaIds":[1]}', '{"confirmed":{"0599000097":"yes"}}', '{"confirmed":[]}', '{"place":[]}', '{"place":{"locality":"Dura"}}',
    '{"place":{"locality":{"en":"Dura"}}}', '{"place":{"landmark":5}}', '{"place":{"at":{"lat":"31.5","lng":35}}}',
  ])("starts clean from damaged storage: %s", async raw => {
    values.set(signUpKey, raw);
    expect((await fresh()).readDraft()).toEqual({});
  });

  it("survives from before pickup locations could be pinned, without the middle of the town as a pin", async () => {
    const typed = { kind: "merchant", phone, shopName: "Huda Books" };
    values.set(signUpKey, JSON.stringify({ ...typed, pickup: { address: dura.locality, at: { lat: 31.507, lng: 35.024 } } }));
    const { pickupFor, readDraft } = await fresh();
    expect(readDraft()).toMatchObject(typed);
    expect(pickupFor(readDraft(), areas)).toMatchObject({ field: "at" });
  });

  it("stays in memory when storage is blocked", async () => {
    vi.stubGlobal("window", { get localStorage() { throw new Error("blocked"); } });
    const { readDraft, writeDraft } = await fresh();
    writeDraft({ kind: "driver" });
    expect(readDraft()).toEqual({ kind: "driver" });
  });
});

it("uses the pin for signup even when the draft named a different town", async () => {
  const { pickupFor } = await fresh();
  const at = { lat: 31.58, lng: 35.102 };
  const place = { ...dura, landmark: "Next to the bakery" };
  expect(pickupFor({ place: { ...place, at } }, areas)).toEqual({
    name: { en: "Store", ar: "المتجر" }, locality: { en: "Halhul", ar: "حلحول" }, landmark: "", at,
  });
  expect(pickupFor({ place }, areas)).toMatchObject({ field: "at" });
  expect(pickupFor({ place: { ...place, at: { lat: 31.778, lng: 35.23 } } }, areas)).toMatchObject({ field: "at" });
  expect(pickupFor({}, areas)).toMatchObject({ field: "at" });
});

describe("a contact confirmed at sign-in", () => {
  it("is kept with everything typed before", async () => {
    const { isConfirmed, keepContact, readDraft, writeDraft } = await fresh();
    writeDraft({ kind: "merchant", shopName: "Huda Books", known: "0599000001" });
    keepContact(phone);
    keepContact(email);
    const draft = readDraft();
    expect(draft).toMatchObject({ kind: "merchant", shopName: "Huda Books", phone, email });
    expect(draft.known).toBeUndefined();
    expect(isConfirmed(draft, phone, now)).toBe(true);
    expect(isConfirmed(draft, email, now + hour)).toBe(false);
  });

  it("keeps the code picked for the phone", async () => {
    const { keepContact, openStep, readDraft } = await fresh();
    keepContact("+972599000097");
    const draft = { ...readDraft(), kind: "merchant" } as const;
    expect(draft.phone).toBe("+972599000097");
    // It is the same phone under both codes, so neither needs a second code.
    for (const same of [draft.phone, phone]) expect(openStep({ ...draft, phone: same }, null, now, false)).toBe("shop");
  });

  it("forgets a phone that has an account once sign-in has shown it", async () => {
    const { forgetKnown, readDraft, writeDraft } = await fresh();
    writeDraft({ kind: "driver", name: "Nabil", known: "0599000001" });
    forgetKnown();
    expect(readDraft()).toEqual({ kind: "driver", name: "Nabil" });
  });

  it("never holds a password or a code", async () => {
    const { keepContact } = await fresh();
    keepContact(phone);
    expect(Object.keys(JSON.parse(values.get(signUpKey)!)).sort()).toEqual(["confirmed", "phone"]);
  });
});
