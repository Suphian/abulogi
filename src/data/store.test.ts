import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  createSeedState as demo, execute as executeCommand, SCHEMA_VERSION,
  type Actor, type AppState, type Env, type User,
} from "@/domain";
import { create, draft } from "@/domain/fixtures";
import { customersFor, nextInvoiceFor } from "@/domain/merchant";
import { scopeState } from "@/domain/scope";
import { codesKey, recipientCodeKey, sessionKey, stateKey } from "./storage";
import { photoStorage, storePhoto } from "./photoStorage";
import { createStore } from "./store";

function storage() {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: vi.fn((key: string, value: string) => { data.set(key, value); }),
    removeItem: (key: string) => { data.delete(key); },
  };
}

const name = { en: "Demo", ar: "تجربة" };
const owner: Actor = { kind: "user", userId: "owner" };
const user: User = { id: "owner", name, roles: ["owner"], status: "active", sessions: [] };

function seed(): AppState {
  return {
    schemaVersion: SCHEMA_VERSION, nextParcelNumber: 1,
    users: [user, { ...user, id: "new", status: "invited" }, { ...user, id: "held", status: "suspended" }],
    shops: [], areas: [], parcels: [], issues: [], remittances: [], payouts: [], driverLocations: [],
    messages: [], audit: [],
    settings: {
      companyName: name, supportPhone: "0599000000", openFrom: "08:00", openTo: "17:00",
      workDays: [0], carrierName: name, sizeSurchargeAgorot: { small: 0, medium: 0, large: 0 },
      returnFeeAgorot: 0, maxAmountDueAgorot: 15000, payoutDueDays: 7, allowPartPayment: false,
      hub: { name, at: { lat: 31.53, lng: 35.1 } },
    },
  };
}

let id = 0;
const env: Env = { now: () => new Date("2026-12-25T09:00:00Z"), newId: () => String(++id) };
const execute = vi.fn(executeCommand);
const createSeedState = vi.fn(seed);

function browser(local = storage(), session = storage()) {
  const store = createStore({ local: () => local, session: () => session, execute, createSeedState, env });
  const read = () => JSON.parse(local.getItem(stateKey)!) as AppState;
  const write = (state: AppState) => local.setItem(stateKey, JSON.stringify(state));
  return { store, local, session, read, write };
}

beforeEach(() => { vi.clearAllMocks(); });

describe("the shared demo", () => {
  it("adds missing demo contact options without replacing a saved number", () => {
    const { store, write, read } = browser();
    const saved = demo(env);
    const shop = saved.users.find(u => u.id === "u-shop-shoes")!;
    delete shop.email;
    shop.phone = "0599000096";
    delete saved.users.find(u => u.id === "u-owner")!.phone;
    write(saved);
    store.refresh();
    expect(read().users.find(u => u.id === shop.id)).toMatchObject({ phone: shop.phone, email: "shop-shoes@abulogi.example" });
    expect(read().users.find(u => u.id === "u-owner")?.phone).toBe("0599000011");
    expect(createSeedState).not.toHaveBeenCalled();
  });

  it.each([["Samar", "سمر"], ["Samir", "سمير"]])("updates %s without resetting saved data", (en, ar) => {
    const { store, write, read } = browser();
    const current = demo(env);
    current.nextParcelNumber += 7;
    const saved = structuredClone(current);
    saved.users.find(u => u.id === "u-shop-shoes")!.name = { en, ar };
    saved.shops.find(s => s.id === "shop-shoes")!.contactName = ar;
    write(saved);
    store.refresh();
    expect(read()).toEqual(current);
    expect(read().users.find(u => u.id === "u-shop-shoes")?.name).toEqual({ en: "Sameer", ar: "سمير" });
    expect(read().shops.find(s => s.id === "shop-shoes")?.contactName).toBe("سمير");
    expect(createSeedState).not.toHaveBeenCalled();
  });

  it.each([true, false])("keeps older shipments with retired fields (inventory saved: %s)", withInventory => {
    const { store, write, read } = browser();
    const saved = demo(env);
    const first = saved.parcels[0];
    const item = { sku: "BLUE", quantity: 2 };
    const legacy = { ...saved, inventory: withInventory ? [item] : undefined, parcels: [{ ...first, stock: item }] };
    write(legacy);
    store.refresh();
    expect(store.getSnapshot()?.state.parcels).toEqual([first]);
    expect(read()).toEqual({ ...saved, parcels: [first] });
    expect(createSeedState).not.toHaveBeenCalled();
  });

  it("restores the full demo with its latest session instead of reseeding", () => {
    const { store, local, session, write } = browser();
    const initial = demo(env);
    write(initial);
    expect(store.signIn("u-shop-shoes").ok).toBe(true);
    const reloaded = browser(local, session).store;
    reloaded.refresh();
    expect(reloaded.getSnapshot()?.user?.id).toBe("u-shop-shoes");
    expect(reloaded.getSnapshot()?.state.nextParcelNumber).toBe(initial.nextParcelNumber);
    expect(createSeedState).not.toHaveBeenCalled();
  });

  it("starts empty for hydration, writes one seed, and reuses stable snapshots on reads", () => {
    const { store, read, local } = browser();
    expect(store.getSnapshot()).toBeNull();
    expect(local.setItem).not.toHaveBeenCalled();
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);
    const first = store.getSnapshot();
    expect(first?.state).toEqual(read());
    store.refresh();
    expect(store.getSnapshot()).toBe(first);
    expect(listener).toHaveBeenCalledOnce();
    unsubscribe();
    store.resetDemo();
    expect(listener).toHaveBeenCalledOnce();
  });

  it.each([
    "not JSON", "null", "[]", "{}",
    JSON.stringify({ ...seed(), users: [null] }),
    JSON.stringify({ ...seed(), users: [{ ...user, roles: ["unknown"] }] }),
    JSON.stringify({ ...seed(), parcels: [{ id: "broken" }] }),
    JSON.stringify({ ...seed(), schemaVersion: SCHEMA_VERSION - 1 }),
  ])("repairs corrupt or obsolete storage (case %#)", (raw) => {
    const { store, local, read } = browser();
    local.setItem(stateKey, raw);
    store.refresh();
    expect(createSeedState).toHaveBeenCalledOnce();
    expect(read()).toEqual(seed());
    expect(store.getSnapshot()?.memoryOnly).toBe(false);
  });

  it("runs against the latest persisted state before the storage event arrives", () => {
    const { store, write, read } = browser();
    store.signIn("owner");
    const settings = { ...seed().settings, payoutDueDays: 10 };
    const notified = vi.fn();
    store.subscribe(() => notified(read()));
    write({ ...read(), nextParcelNumber: 43 });
    const result = store.run(owner, { type: "saveSettings", settings });
    expect(result.ok).toBe(true);
    expect(read()).toMatchObject({ nextParcelNumber: 43, settings });
    expect(notified).toHaveBeenLastCalledWith(read());
    expect(store.getSnapshot()?.state).toEqual(read());
  });

  it("gives two open tabs different invoice numbers, even before one hears about the other", () => {
    const { store, write, read, local } = browser();
    write(demo(env));
    const other = browser(local).store;
    const actor = { kind: "user", userId: "u-shop-shoes" } as const;
    const submit = (submitKey: string) => ({ ...create, submitKey, draft: { ...draft, invoiceNumber: "" } });
    const shown = () => [store, other].map(tab => nextInvoiceFor(tab.getSnapshot()!.state, actor));
    store.signIn(actor.userId);
    other.signIn(actor.userId);
    expect(shown()).toEqual(["INV-238", "INV-238"]);
    expect(store.run(actor, submit("one")).ok).toBe(true);
    expect(shown()).toEqual(["INV-239", "INV-238"]);
    expect(other.run(actor, submit("two")).ok).toBe(true);
    expect(read().parcels.slice(-2).map(p => p.invoiceNumber)).toEqual(["INV-238", "INV-239"]);
  });

  it("does not write a failed command and passes a buyer token independently of the tab's user", () => {
    const { store, local } = browser();
    store.signIn("owner");
    local.setItem.mockClear();
    const actor: Actor = { kind: "buyer", token: "demo" };
    expect(store.run(actor, { type: "buyerConfirm" }).ok).toBe(false);
    expect(execute).toHaveBeenCalledWith(expect.any(Object), actor, { type: "buyerConfirm" }, env);
    expect(local.setItem).not.toHaveBeenCalled();
  });

  it("retains changes after quota exhaustion, even after another refresh", () => {
    const { store, local, read } = browser();
    store.refresh();
    local.setItem.mockImplementation(() => { throw new Error("quota"); });
    store.signIn("owner");
    store.refresh();
    expect(store.getSnapshot()).toMatchObject({ user: { id: "owner" }, memoryOnly: true });
    expect(read().users[0].sessions).toEqual([]);
  });

  it("keeps working if accessing either storage throws", () => {
    const blocked = () => { throw new Error("blocked"); };
    const store = createStore({ local: blocked, session: blocked, env, createSeedState, execute });
    store.signIn("owner");
    store.refresh();
    expect(store.getSnapshot()).toMatchObject({ user: { id: "owner" }, memoryOnly: true });
    store.signOut();
    expect(store.getSnapshot()?.user).toBeNull();
  });
});

describe("tracking numbers in saved data", () => {
  it("numbers parcels saved before this once, in any tab, and never changes them", () => {
    const { store, local, read, write } = browser();
    const current = demo(env);
    const saved = structuredClone(current);
    for (const p of saved.parcels) delete (p as Partial<typeof p>).trackingNumber;
    write(saved);
    store.refresh();
    expect(read()).toEqual(current);
    expect(createSeedState).not.toHaveBeenCalled();
    local.setItem.mockClear();
    store.refresh();
    browser(local).store.refresh();
    expect(local.setItem).not.toHaveBeenCalled();
    expect(read()).toEqual(current);
  });
});

describe("a code for the recipient", () => {
  const minute = 60_000;

  /** One parcel, opened by its number in a few tabs of the same browser. */
  function delivery() {
    const first = browser();
    first.write(demo(env));
    const { trackingNumber: number, buyerToken } = first.read().parcels.find(p => p.id === "ABU-1020")!;
    return { ...first, number, path: "/b/" + buyerToken, tab: () => browser(first.local) };
  }
  const wrong = (code: string) => code.replace(/./g, digit => String((Number(digit) + 1) % 10));

  it("is known only to the tab that asked, and opens the private page without signing anyone in", () => {
    const { store, local, session, number, path, tab } = delivery();
    const { code, to } = store.recipientCodes.request(number).challenge!;
    expect(code).toMatch(/^\d{6}$/);
    expect(to).toEqual({ channel: "sms", address: expect.stringMatching(/^\+970 •• ••• ••\d\d$/) });
    expect(local.getItem(stateKey)).not.toContain(code);
    expect(session.getItem(recipientCodeKey)).toContain(code);
    // Another tab learns only that it has to wait before it can ask.
    const other = tab();
    expect(other.store.recipientCodes.current(number).challenge).toMatchObject({ code: "", last: false });
    expect(JSON.stringify(other.store.recipientCodes.request(number))).not.toContain(code);
    expect(other.store.recipientCodes.check(number, code).status).toBe("incorrect");
    // The tab that asked still has it after a reload.
    const reloaded = browser(local, session).store;
    expect(reloaded.recipientCodes.current(number).challenge).toMatchObject({ code, to });
    expect(reloaded.recipientCodes.check(number, code)).toMatchObject({ status: "valid", path });
    expect(reloaded.recipientCodes.check(number, code).status).toBe("expired");
    expect(session.getItem(recipientCodeKey)).toBeNull();
    reloaded.refresh();
    expect(reloaded.getSnapshot()?.user).toBeNull();
  });

  it("keeps the wait and the count through a reload and in every tab", () => {
    const { store, session, number, tab } = delivery();
    const { code } = store.recipientCodes.request(number).challenge!;
    for (let i = 0; i < 5; i++) store.recipientCodes.check(number, wrong(code));
    for (const { recipientCodes } of [store, tab().store]) {
      const { challenge, now } = recipientCodes.current(number);
      expect(challenge).toMatchObject({ lockedUntil: now + 5 * minute, last: false });
      expect(recipientCodes.check(number, code).status).toBe("locked");
    }
    expect(store.recipientCodes.current("4827 3915 0648").challenge).toBeNull();
    store.resetDemo();
    expect(session.getItem(recipientCodeKey)).toBeNull();
  });

  it("tells an open form about a change in another tab, and nobody that a code was asked for", () => {
    const { store, number, tab } = delivery();
    store.recipientCodes.request(number);
    const update = vi.fn();
    const stop = store.recipientCodes.watch(number, update);
    update.mockClear();
    const other = tab();
    for (let i = 0; i < 5; i++) other.store.recipientCodes.check(number, "000000");
    store.refresh();
    expect(update).toHaveBeenLastCalledWith(expect.objectContaining({ lockedUntil: env.now().getTime() + 5 * minute }));
    expect(store.getSnapshot()!.state.recipientCodes).toBeUndefined();
    stop();
    update.mockClear();
    other.store.signIn("u-owner");
    store.refresh();
    expect(update).not.toHaveBeenCalled();
    expect(JSON.stringify(other.store.getSnapshot())).not.toContain("recipientCodes");
  });

  it("works in this tab when nothing can be stored", () => {
    const blocked = () => { throw new Error("blocked"); };
    const { store } = browser({ getItem: blocked, setItem: vi.fn(blocked), removeItem: blocked },
      { getItem: blocked, setItem: vi.fn(blocked), removeItem: blocked });
    createSeedState.mockImplementationOnce(() => demo(env));
    store.refresh();
    const p = store.getSnapshot()!.state.parcels.find(p => p.id === "ABU-1020")!;
    const { challenge, stored } = store.recipientCodes.request(p.trackingNumber);
    expect(stored).toBe(false);
    expect(store.recipientCodes.check(p.trackingNumber, challenge!.code)).toMatchObject({ status: "valid", path: "/b/" + p.buyerToken });
  });
});

describe("package photos across tabs", () => {
  const actor = { kind: "user", userId: "u-driver-1" } as const;
  const command = { type: "addParcelPhoto", parcelId: "ABU-1020", photoId: "test-photo", stage: "delivery" } as const;

  it("refreshes metadata in the dispatch tab, stores no bytes and clears IndexedDB on reset", async () => {
    const { store, local, write } = browser();
    write(demo(env));
    const dispatch = browser(local).store;
    dispatch.signIn("u-dispatch");
    store.signIn(actor.userId);
    const jpeg = new Blob(["image-bytes"], { type: "image/jpeg" });
    const add = vi.spyOn(photoStorage, "add").mockResolvedValueOnce(command.photoId);
    const clear = vi.spyOn(photoStorage, "clear").mockResolvedValueOnce(undefined);
    try {
      expect(await storePhoto(command.photoId, jpeg, () => store.run(actor, command).ok)).toBe(true);
      expect(add).toHaveBeenCalledWith(command.photoId, jpeg);
      expect(local.getItem(stateKey)).not.toContain("image-bytes");
      const read = () => dispatch.getSnapshot()!.state.parcels.find(p => p.id === command.parcelId)!;
      expect(read().photos).toBeUndefined();
      dispatch.refresh();
      expect(read().photos).toEqual([{ id: command.photoId, by: actor.userId, stage: "delivery", at: env.now().toISOString() }]);
      dispatch.signIn("u-finance");
      expect(read().photos).toBeUndefined();
      expect(read().history.some(e => e.type === "photo_added")).toBe(false);
      dispatch.signIn("u-shop-shoes");
      expect(read().photos?.[0].id).toBe(command.photoId);
      await store.resetDemo();
      expect(clear).toHaveBeenCalledOnce();
    } finally {
      add.mockRestore();
      clear.mockRestore();
    }
  });

  it("leaves no photo or event in memory when metadata cannot be saved", () => {
    const { store, local, write, read } = browser();
    write(demo(env));
    store.signIn(actor.userId);
    const before = read();
    local.setItem.mockImplementation(() => { throw new Error("quota"); });
    expect(store.run(actor, command)).toMatchObject({ ok: false, error: { field: "photoStorage" } });
    expect(store.getSnapshot()!.state).toEqual(scopeState(before, actor));
    expect(read()).toEqual(before);
  });

  it("keeps previews private until pickup and drops them when a different driver takes over", () => {
    const { store, write, local } = browser();
    write(demo(env));
    const other = browser(local).store;
    store.signIn("u-driver-2");
    const id = "ABU-1023";
    const draft = { parcelId: id, id: "pending-local", blob: new Blob(["only here"]) };
    expect(store.preparePickup({ kind: "user", userId: "u-driver-2" }, draft)).toBe(true);
    expect(store.getSnapshot()!.pickupDrafts).toEqual([draft]);
    other.signIn("u-dispatch");
    expect(other.getSnapshot()!.pickupDrafts).toEqual([]);
    expect(local.getItem(stateKey)).not.toContain(draft.id);
    expect(other.run({ kind: "user", userId: "u-dispatch" }, { type: "assignParcels", parcelIds: [id],
      assignee: { kind: "driver", userId: actor.userId } }).ok).toBe(true);
    store.refresh();
    expect(store.getSnapshot()!.pickupDrafts).toEqual([]);
  });
});

describe("saved customers across tabs", () => {
  const shoes: Actor = { kind: "user", userId: "u-shop-shoes" }, phones: Actor = { kind: "user", userId: "u-shop-phones" };
  const shopsIn = (state: AppState) => [...new Set(state.customers!.map(c => c.shopId))];

  it("shows each tab only its own shop's customers, and dispatch, drivers and visitors none", () => {
    const first = browser();
    first.write(demo(env));
    const tabs = Object.fromEntries(["u-shop-shoes", "u-shop-phones", "u-dispatch", "u-driver-1", "u-owner"].map(id => {
      const tab = browser(first.local).store;
      tab.signIn(id);
      return [id, tab];
    }));
    first.store.refresh();
    expect(shopsIn(first.store.getSnapshot()!.state)).toEqual([]);
    const customer = { name: "Safa", phone: "0599000099" };
    const result = tabs["u-shop-shoes"].run(shoes, { type: "saveCustomer", customer });
    expect(result.ok && shopsIn(result.value)).toEqual(["shop-shoes"]);
    for (const [id, tab] of Object.entries(tabs)) {
      tab.refresh();
      expect(shopsIn(tab.getSnapshot()!.state), id)
        .toEqual(id === "u-shop-shoes" ? ["shop-shoes"] : id === "u-shop-phones" ? ["shop-phones"] : []);
    }
    // The complete list stays in storage for the other shop's next command.
    expect(shopsIn(first.read()).sort()).toEqual(["shop-home", "shop-phones", "shop-shoes"]);
    expect(tabs["u-shop-phones"].run(phones, { type: "saveCustomer", customer }).ok).toBe(true);
    expect(first.read().customers!.filter(c => c.phone === customer.phone).map(c => c.shopId)).toEqual(["shop-shoes", "shop-phones"]);
  });

  it("fills the list once from data saved before customers existed", () => {
    const { store, read, write, local } = browser();
    const { customers, ...old } = demo(env);
    write(old);
    store.signIn("u-shop-shoes");
    const mine = customersFor(store.getSnapshot()!.state, shoes).all;
    expect(mine.map(c => c.customer.phone).sort())
      .toEqual(customers!.filter(c => c.shopId === "shop-shoes").map(c => c.phone).sort());
    expect(read().parcels).toEqual(old.parcels);
    expect(createSeedState).not.toHaveBeenCalled();
    for (const { customer } of mine) store.run(shoes, { type: "removeCustomer", customerId: customer.id });
    browser(local).store.refresh();
    expect(read().customers!.some(c => c.shopId === "shop-shoes")).toBe(false);
  });
});

describe("the current tab", () => {
  it("restores a session on reload but keeps another tab independent", () => {
    const { store, session, local } = browser();
    store.signIn("owner");
    const reload = browser(local, session).store;
    const other = browser(local).store;
    reload.refresh();
    other.refresh();
    expect(reload.getSnapshot()?.user?.id).toBe("owner");
    expect(other.getSnapshot()?.user).toBeNull();
    other.signIn("owner");
    reload.signOut();
    expect(session.getItem(sessionKey)).toBeNull();
    other.refresh();
    expect(other.getSnapshot()?.user?.sessions).toHaveLength(1);
  });

  it.each(["suspended", "revoked", "removed"])("drops a %s session on storage refresh", (reason) => {
    const { store, session, read, write } = browser();
    store.signIn("owner");
    const newest = read();
    if (reason === "suspended") newest.users[0].status = "suspended";
    if (reason === "revoked") newest.users[0].sessions = [];
    if (reason === "removed") newest.users.shift();
    write(newest);
    store.refresh();
    expect(store.getSnapshot()?.user).toBeNull();
    expect(session.getItem(sessionKey)).toBeNull();
  });

  it("blocks a command immediately if the device was signed out elsewhere", () => {
    const { store, write } = browser();
    store.signIn("owner");
    write(seed());
    expect(store.run(owner, { type: "signOutEverywhere", userId: "owner" }).ok).toBe(false);
    expect(execute).not.toHaveBeenCalled();
    expect(store.getSnapshot()?.user).toBeNull();
  });

  it("rejects suspended people and propagates invite errors before creating a session", () => {
    const { store, session } = browser();
    expect(store.signIn("held").ok).toBe(false);
    const expired = { ok: false, error: { code: "invite_expired" } } as const;
    expect(store.signIn("new")).toEqual(expired);
    expect(session.getItem(sessionKey)).toBeNull();
  });

  it("registers the newly accepted user in the state returned by the domain", () => {
    const { store, read, write } = browser();
    const invited = seed();
    invited.users[1].inviteExpiresAt = "2026-12-26T09:00:00Z";
    write(invited);
    expect(store.signIn("new")).toMatchObject({ ok: true, value: { status: "active" } });
    expect(execute).toHaveBeenCalledWith(expect.any(Object), { kind: "user", userId: "new" },
      { type: "acceptInvite", userId: "new" }, env);
    expect(read().users[1].sessions).toHaveLength(1);
  });

  it("resets the data, signed-in person and sign-in challenge", () => {
    const { store, session, local, read } = browser();
    store.signIn("owner");
    local.setItem(codesKey, "{}");
    store.resetDemo();
    expect(read()).toEqual(seed());
    expect(local.getItem(codesKey)).toBeNull();
    expect(session.getItem(sessionKey)).toBeNull();
    expect(store.getSnapshot()?.user).toBeNull();
  });
});
