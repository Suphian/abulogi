import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  createSeedState as demo, execute as executeCommand, offersFor, SCHEMA_VERSION,
  type Actor, type AppState, type Env, type User,
} from "@/domain";
import { create, draft } from "@/domain/fixtures";
import { customersFor, nextInvoiceFor } from "@/domain/merchant";
import { offerTaken } from "@/domain/online";
import { codesKey, sessionKey, stateKey } from "./storage";
import { photoStorage, storePhoto } from "./photoStorage";
import { createStore } from "./store";
import { relayFor } from "@/domain/relay";
import { buyerView, parcelFor } from "@/domain";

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
      serviceFeeBps: 250,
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
  it("gives already accepted shipments private codes just once when upgrading a save", () => {
    const { store, write, read } = browser();
    const saved = demo(env);
    delete saved.callCodes;
    const p = saved.parcels.find(p => p.id === "ABU-1020")!;
    write(saved);
    store.refresh();
    const a = { kind: "buyer", token: p.buyerToken } as const;
    const first = relayFor(store.buyerState(a.token), a, p.id);
    expect(first?.code).toMatch(/^\d{10}$/);
    store.refresh();
    expect(relayFor(store.buyerState(a.token), a, p.id)).toEqual(first);
    expect(read().parcels).toEqual(saved.parcels);
    expect(read().audit).toEqual(saved.audit);
    expect(store.getSnapshot()?.state.callCodes).toBeUndefined();
  });
  it("resolves a verified login and only the fixed demo links without publishing a directory", () => {
    const { store, write } = browser();
    const s = demo(env);
    const person = s.users.find(u => u.id === "u-shop-shoes")!;
    write(s);
    store.refresh();
    // Whichever way the same number is written, and never a name or a contact.
    for (const typed of [person.phone!, "+972 " + person.phone!.slice(1), person.email!]) {
      expect(store.accountsFor(typed)).toEqual([{ id: person.id, status: "active" }]);
    }
    for (const unknown of ["unknown@example.test", "0569000999", ""]) expect(store.accountsFor(unknown)).toEqual([]);
    expect(store.demoLink()).toBe(s.parcels.find(p => p.id === "ABU-1023")!.buyerToken);
    expect(store.demoLink("ABU-1031")).toBeUndefined();
    expect(store.getSnapshot()?.state.users).toEqual([]);
    expect(store.getSnapshot()?.state.parcels).toEqual([]);
  });

  it("keeps old state intact and scopes snapshots and command results even for a buyer link in a driver tab", () => {
    const { store, write, read } = browser();
    const old = JSON.parse(JSON.stringify(demo(env))) as AppState;
    const id = "ABU-1020";
    const p = old.parcels.find(p => p.id === id)!;
    const actor = { kind: "user", userId: "u-driver-1" } as const;
    const buyer = { kind: "buyer", token: p.buyerToken } as const;
    const driverPhone = old.users.find(u => u.id === actor.userId)!.phone!;
    write(old);
    store.signIn(actor.userId);
    const state = store.getSnapshot()!.state;
    const relay = relayFor(old, actor, id);
    expect(relay).not.toBeNull();
    expect(relayFor(state, actor, id)).toEqual(relay);
    expect(JSON.stringify(state)).not.toContain(p.buyer.phone);
    expect(JSON.stringify(store.buyerState(buyer.token))).not.toContain(driverPhone);
    expect(buyerView(store.buyerState(buyer.token), buyer.token)?.parcelId).toBe(id);
    const customerLine = relayFor(store.buyerState(buyer.token), buyer, id);
    expect(customerLine?.number).toBe(relay?.number);
    expect(customerLine?.code).not.toBe(relay?.code);
    expect(JSON.stringify(state)).not.toContain(customerLine!.code);
    expect(JSON.stringify(store.buyerState(buyer.token))).not.toContain(relay!.code);
    const change = store.run(buyer, { type: "buyerDirections", landmark: "Gate 8" });
    expect(change.ok).toBe(true);
    expect(JSON.stringify(change)).not.toContain(driverPhone);
    const message = store.run(actor, { type: "sendChat", contact: "support", text: "Check" });
    expect(message.ok).toBe(true);
    expect(JSON.stringify(message)).not.toContain(p.buyer.phone);
    expect(parcelFor(store.getSnapshot()!.state, actor, id)?.buyer.landmark).toBe("Gate 8");
    expect(read().parcels.find(item => item.id === id)?.buyer.phone).toBe(p.buyer.phone);
    expect(createSeedState).not.toHaveBeenCalled();
  });

  it("rechecks a driver's offer against the other tab's acceptance before the storage event", () => {
    const first = browser();
    const second = browser(first.local);
    const saved = demo(env);
    const p = saved.parcels.find(row => row.status === "submitted" && !row.assignee && !row.hold)!;
    saved.parcels = [p];
    const a = { kind: "user", userId: "u-driver-1" } as const;
    const b = { kind: "user", userId: "u-driver-2" } as const;
    for (const driver of saved.users.filter(u => u.roles.includes("driver"))) driver.online = true;
    first.write(saved);
    first.store.signIn(a.userId);
    second.store.signIn(b.userId);
    const command = { type: "acceptOffer" as const, parcelIds: [p.id] };
    expect(offersFor(first.store.getSnapshot()!.state, a, env.now())).toHaveLength(1);
    expect(first.store.run(a, command).ok).toBe(true);
    expect(offersFor(second.store.getSnapshot()!.state, b, env.now())).toHaveLength(1);
    expect(second.store.run(b, command)).toMatchObject({ ok: false, error: { field: "offer_unavailable" } });
    expect(second.read().parcels[0].assignee).toEqual({ kind: "driver", userId: a.userId });
  });

  it("replaces a version 2 demo and clears its signed-in tab once", () => {
    const { store, session, write, read } = browser();
    write(demo(env));
    expect(store.signIn("u-shop-shoes").ok).toBe(true);
    write({ ...read(), schemaVersion: 2 });
    store.refresh();
    expect(read()).toEqual(seed());
    expect(read().schemaVersion).toBe(3);
    expect(store.getSnapshot()?.user).toBeNull();
    expect(session.getItem(sessionKey)).toBeNull();
    store.refresh();
    expect(createSeedState).toHaveBeenCalledOnce();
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
    expect(read().users).toHaveLength(3);
    expect(first?.state.users).toEqual([]);
    // Signed out, so only what anyone may know.
    expect(first?.state.settings).toMatchObject({ supportPhone: "0599000000", companyName: { en: "", ar: "" }, serviceFeeBps: 0 });
    expect(first?.state.parcels).toEqual([]);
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
    JSON.stringify({ ...seed(), users: [{ ...user, online: "false" }] }),
    JSON.stringify({ ...seed(), offerAnswers: [null] }),
    JSON.stringify({ ...seed(), parcels: [{ id: "broken" }] }),
    JSON.stringify({ ...seed(), parcels: [{ ...demo(env).parcels[0], trackingNumber: undefined }] }),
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
    expect(store.getSnapshot()?.state).toEqual({ ...read(), driverChats: [], runCalls: {} });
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
  it("keeps the wait after five wrong answers through a reload and into other tabs", () => {
    const { store, local, read, write } = browser();
    write(demo(env));
    const p = read().parcels.find(p => p.id === "ABU-1020")!;
    const right = p.buyer.phone!.slice(-4);
    for (let i = 0; i < 4; i++) expect(store.confirmRecipient(p.trackingNumber, "0000")).toEqual({ status: "incorrect" });
    expect(store.confirmRecipient(p.trackingNumber, "0000")).toMatchObject({ status: "locked" });
    const reloaded = browser(local).store;
    expect(reloaded.confirmRecipient(p.trackingNumber, right)).toMatchObject({ status: "locked" });
    expect(store.confirmRecipient("4827 3915 0648", right)).toEqual({ status: "incorrect" });
  });

  it("opens the private page without signing anyone in or writing a thing", () => {
    const { store, local, read, write } = browser();
    write(demo(env));
    const p = read().parcels.find(p => p.id === "ABU-1020")!;
    local.setItem.mockClear();
    expect(store.confirmRecipient(p.trackingNumber, p.buyer.phone!.slice(-4))).toEqual({ status: "valid", path: "/b/" + p.buyerToken });
    expect(local.setItem).not.toHaveBeenCalled();
    store.refresh();
    expect(store.getSnapshot()?.user).toBeNull();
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
    const beforeView = store.getSnapshot()!.state;
    local.setItem.mockImplementation(() => { throw new Error("quota"); });
    expect(store.run(actor, command)).toMatchObject({ ok: false, error: { field: "photoStorage" } });
    expect(store.getSnapshot()!.state).toEqual(beforeView);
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

describe("a driver's switch across tabs", () => {
  const karam = { kind: "user", userId: "u-driver-1" } as const;
  const dana = { kind: "user", userId: "u-driver-2" } as const;
  const online = (store: ReturnType<typeof createStore>) =>
    store.getSnapshot()!.state.users.filter(u => u.online).map(u => u.id);

  it("opens data saved before the switch, keeps it on after a reload and tells the other tab", () => {
    const { store, local, session, write } = browser();
    const saved = demo(env);
    for (const u of saved.users) delete u.online;
    write(saved);
    const dispatch = browser(local).store;
    dispatch.signIn("u-dispatch");
    store.signIn(karam.userId);
    expect(createSeedState).not.toHaveBeenCalled();
    expect(online(store)).toEqual([]);
    expect(store.run(karam, { type: "setOnline", online: true }).ok).toBe(true);
    dispatch.refresh();
    expect(online(dispatch)).toEqual([karam.userId]);
    const reloaded = browser(local, session).store;
    reloaded.refresh();
    expect(online(reloaded)).toEqual([karam.userId]);
    // Someone else takes over the driver's tab.
    reloaded.signIn("u-shop-shoes");
    dispatch.refresh();
    expect(online(dispatch)).toEqual([]);
  });

  it("gives work to the first driver to accept, before the other tab hears about it", () => {
    const { store, local, write } = browser();
    write(demo(env));
    const other = browser(local).store;
    store.signIn(karam.userId);
    other.signIn(dana.userId);
    store.run(karam, { type: "setOnline", online: true });
    const [{ parcelIds }] = offersFor(store.getSnapshot()!.state, karam, env.now());
    expect(store.run(karam, { type: "acceptOffer", parcelIds }).ok).toBe(true);
    expect(offerTaken(other.getSnapshot()!.state, dana, parcelIds)).toBe(false);
    expect(other.run(dana, { type: "acceptOffer", parcelIds }).ok).toBe(false);
    expect(offerTaken(other.getSnapshot()!.state, dana, parcelIds)).toBe(true);
  });
});
