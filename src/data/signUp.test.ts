import { describe, expect, it, vi } from "vitest";
import { createSeedState, execute, SCHEMA_VERSION, type AppState, type Command, type Env,
  type NewAccount } from "@/domain";
import { sessionKey, signUpKey, stateKey } from "./storage";
import { createStore } from "./store";

function storage() {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: vi.fn((key: string, value: string) => { data.set(key, value); }),
    removeItem: (key: string) => { data.delete(key); },
  };
}

let id = 0;
const env: Env = { now: () => new Date("2026-12-25T10:00:00Z"), newId: () => "id-" + ++id };

function browser(local = storage(), session = storage()) {
  const seed = vi.fn(createSeedState);
  const store = createStore({ local: () => local, session: () => session, execute, createSeedState: seed, env });
  const read = () => JSON.parse(local.getItem(stateKey)!) as AppState;
  return { store, local, session, read, seed, here: () => store.getSnapshot()! };
}

const phone = "0599000097";
const dura = { en: "Dura", ar: "دورا" };
type Details = { name: string; account: NewAccount };
const merchant: Details = { name: "Huda", account: { kind: "merchant", shopName: "Huda Books",
  pickup: { name: { en: "Store", ar: "المتجر" }, locality: dura, landmark: "Next to the bakery" } } };
const driver: Details = { name: "Nabil", account: { kind: "driver", vehicle: "van", areaIds: ["dura"] } };

/** The driver's own tab, and an admin in another tab of the same browser. */
function waiting() {
  const mine = browser();
  const added = mine.store.signUp({ phone }, driver);
  if (!added.ok) throw new Error(added.error.code);
  const userId = added.value.id;
  const office = browser(mine.local);
  office.store.signIn("u-admin");
  return { ...mine, office, userId,
    decide: (type: "approveDriver" | "declineDriver") =>
      office.store.run({ kind: "user", userId: "u-admin" }, { type, userId }).ok };
}

describe("opening an account", () => {
  it("signs a merchant in straight away", () => {
    const { store, here, read } = browser();
    expect(store.signUp({ phone }, merchant)).toMatchObject({ ok: true, value: { status: "active", roles: ["merchant"] } });
    expect(here().user).toMatchObject({ phone, name: { en: "Huda", ar: "Huda" } });
    expect(here().user?.sessions).toHaveLength(1);
    expect(here().applicant).toBeNull();
    expect(read().shops.at(-1)?.name.en).toBe("Huda Books");
  });

  it("adds nothing and signs nobody in when the phone is taken", () => {
    const { store, session, read, here } = browser();
    store.refresh();
    const before = read();
    for (const taken of ["0599000001", "0599000016"]) {
      expect(store.signUp({ phone: taken }, merchant)).toEqual({ ok: false, error: { code: "contact_taken", field: "phone" } });
    }
    expect(read()).toEqual(before);
    expect(session.getItem(sessionKey)).toBeNull();
    expect(here().user).toBeNull();
  });

  it("cannot be reached through the command a signed-in screen runs", () => {
    const { store, read } = browser();
    store.refresh();
    const before = read();
    const command: Command = { type: "signUp", ...merchant };
    expect(store.run({ kind: "visitor", phone }, command)).toMatchObject({ ok: false, error: { code: "not_allowed" } });
    expect(store.run(null, command).ok).toBe(false);
    expect(read()).toEqual(before);
  });

  it("works with storage turned off", () => {
    const blocked = () => { throw new Error("blocked"); };
    const store = createStore({ local: blocked, session: blocked, env, createSeedState, execute });
    expect(store.signUp({ phone }, merchant).ok).toBe(true);
    store.refresh();
    expect(store.getSnapshot()).toMatchObject({ user: { phone }, memoryOnly: true });
  });
});

describe("a driver waiting for approval", () => {
  it("is never the signed-in person, and cannot run a command", () => {
    const { here, store, userId } = waiting();
    expect(here().user).toBeNull();
    expect(here().applicant).toMatchObject({ id: userId, status: "pending" });
    const me = { kind: "user", userId } as const;
    expect(store.run(me, { type: "shareLocation", at: { lat: 31.5, lng: 35 }, source: "phone" }).ok).toBe(false);
    expect(store.run(me, { type: "approveDriver", userId }).ok).toBe(false);
    expect(here().applicant?.id).toBe(userId);
  });

  it("keeps waiting after a reload, and gets in as soon as staff approve", () => {
    const { local, session, userId, decide } = waiting();
    const reloaded = browser(local, session);
    reloaded.store.refresh();
    expect(reloaded.here().applicant?.id).toBe(userId);
    expect(decide("approveDriver")).toBe(true);
    reloaded.store.refresh();
    expect(reloaded.here()).toMatchObject({ user: { id: userId, status: "active" }, applicant: null });
  });

  it("lets a newly approved driver go online in the waiting tab", () => {
    const { store, here, userId, decide } = waiting();
    const me = { kind: "user", userId } as const;
    const goOnline = { type: "setOnline", online: true } as const;
    expect(store.run(me, goOnline).ok).toBe(false);
    expect(decide("approveDriver")).toBe(true);
    store.refresh();
    expect(here().user?.online).toBeFalsy();
    expect(store.run(me, goOnline).ok).toBe(true);
    expect(here().user?.online).toBe(true);
  });

  it("is told when staff decline, and can still be approved later", () => {
    const { store, here, userId, decide } = waiting();
    decide("declineDriver");
    store.refresh();
    expect(here()).toMatchObject({ user: null, applicant: { status: "declined" } });
    decide("approveDriver");
    store.refresh();
    expect(here().user?.id).toBe(userId);
  });

  it("can sign out and come back to the same screen", () => {
    const { store, here, read, session, userId } = waiting();
    store.signOut();
    expect(here()).toMatchObject({ user: null, applicant: null });
    expect(session.getItem(sessionKey)).toBeNull();
    expect(read().users.find(u => u.id === userId)?.sessions).toEqual([]);
    expect(store.signIn(userId)).toMatchObject({ ok: true, value: { status: "pending" } });
    expect(here().applicant?.id).toBe(userId);
  });

  it("is signed out when staff close the session", () => {
    const { store, here, session, office, userId } = waiting();
    office.store.run({ kind: "user", userId: "u-admin" }, { type: "signOutEverywhere", userId });
    store.refresh();
    expect(here().applicant).toBeNull();
    expect(session.getItem(sessionKey)).toBeNull();
  });
});

describe("data already saved in a browser", () => {
  it("opens as it is, without starting over", () => {
    const { store, local, read, seed } = browser();
    const saved = { ...createSeedState(env), nextParcelNumber: 1099 };
    local.setItem(stateKey, JSON.stringify(saved));
    store.refresh();
    expect(saved.schemaVersion).toBe(SCHEMA_VERSION);
    expect(SCHEMA_VERSION).toBe(3);
    expect(read()).toEqual(JSON.parse(JSON.stringify(saved)));
    expect(store.signUp({ phone }, driver).ok).toBe(true);
    expect(read().nextParcelNumber).toBe(1099);
    expect(seed).not.toHaveBeenCalled();
  });

  it("keeps new accounts of both kinds after a reload", () => {
    const { store, local, seed } = browser();
    store.signUp({ phone }, driver);
    store.signUp({ phone: "0569000098" }, merchant);
    const later = browser(local);
    later.store.refresh();
    expect(later.read().users.filter(u => u.phone === phone || u.phone === "0569000098").map(u => u.status))
      .toEqual(["pending", "active"]);
    // Nobody is signed in here, so no screen receives them.
    expect(later.here().state.users).toEqual([]);
    expect(seed).toHaveBeenCalledOnce();
    expect(later.seed).not.toHaveBeenCalled();
  });

  it("drops new accounts and a half-finished sign-up on reset", () => {
    const { store, local, read } = browser();
    store.signUp({ phone }, driver);
    local.setItem(signUpKey, "{}");
    store.resetDemo();
    expect(read().users.some(u => u.phone === phone)).toBe(false);
    expect(local.getItem(signUpKey)).toBeNull();
  });
});
