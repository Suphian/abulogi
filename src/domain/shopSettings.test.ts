import { describe, expect, it } from "vitest";
import { admin, approver, dispatch, driver, finance, fixture, owner, shop, user } from "./fixtures";
import { parcelDefaultsFor, shopSettingsFor } from "./shopSettings";
import type { Command, ParcelDefaults, VehicleKind } from "./types";

const phones = "u-shop-phones";
const town = { areaId: "hebron", locality: { en: "Ein Sara", ar: "عين سارة" } };
const defaults: ParcelDefaults = { size: "medium", vehicles: ["car", "van"], fragile: true, payment: "prepaid", town };
const save = { type: "saveShopSettings", contactName: " Huda ", phone: "+970 569 000 123", defaults } as const;
const own = (f: ReturnType<typeof fixture>) => f.s.shops.find(s => s.id === "shop-shoes")!;

describe("shop settings", () => {
  it("has nothing set for shops saved before settings existed", () => {
    const { s } = fixture();
    expect(shopSettingsFor(s, user(shop))).toEqual({ contactName: "سمير", phone: "0599000001", defaults: {} });
    expect(parcelDefaultsFor(s, user(shop))).toEqual({});
  });

  it("saves the shop's contact and usual choices", () => {
    const f = fixture();
    f.run(shop, save);
    const saved = { contactName: "Huda", phone: "0569000123", defaults };
    expect(own(f)).toMatchObject(saved);
    expect(shopSettingsFor(f.s, user(shop))).toEqual(saved);
    expect(parcelDefaultsFor(f.s, user(shop))).toEqual(defaults);
  });

  it("keeps a WhatsApp number only while it differs from the phone", () => {
    const f = fixture();
    function kept(typed: { phone?: string; whatsapp?: string }) {
      f.run(shop, { ...save, ...typed });
      const { phone, whatsapp } = own(f);
      expect(shopSettingsFor(f.s, user(shop))).toEqual({ contactName: "Huda", phone, whatsapp, defaults });
      return { phone, whatsapp };
    }
    const phone = "0569000123";
    expect(kept({ whatsapp: "00962 79 000 0088" })).toEqual({ phone, whatsapp: "+962790000088" });
    expect(kept({ whatsapp: "056-900-0123" })).toEqual({ phone });
    expect(kept({ whatsapp: "+972 56 900 0123" })).toEqual({ phone, whatsapp: "+972569000123" });
    expect(kept({ whatsapp: " " })).toEqual({ phone });
    // The other code can also be picked in the phone field itself.
    expect(kept({ phone: "+972 56 900 0123" })).toEqual({ phone, whatsapp: "+972569000123" });
    expect(kept({})).toEqual({ phone });
    expect(f.s.audit.slice(-2).map(entry => [entry.before, entry.after])).toEqual([
      ['{"whatsapp":null}', '{"whatsapp":"+972569000123"}'], ['{"whatsapp":"+972569000123"}', '{"whatsapp":null}'],
    ]);
  });

  it("changes only the signed-in shop, and nothing staff control", () => {
    const f = fixture();
    const before = f.s;
    const forged = {
      ...save, id: "shop-phones", shopId: "shop-phones", status: "suspended", name: { en: "X", ar: "X" },
      payoutAccount: { bank: "X", last4: "0000" }, address: { en: "X", ar: "X" },
      defaults: { ...defaults, feeAgorot: 0, status: "suspended" },
    };
    f.run(shop, forged);
    expect(own(f)).toEqual({ ...before.shops.find(s => s.id === "shop-shoes"),
      contactName: "Huda", phone: "0569000123", defaults });
    expect({ ...f.s, shops: f.s.shops.filter(s => s.id !== "shop-shoes"), audit: [] })
      .toEqual({ ...before, shops: before.shops.filter(s => s.id !== "shop-shoes"), audit: [] });
  });

  it("never gives one shop's choices to another shop or to staff", () => {
    const f = fixture();
    f.run(shop, save);
    expect(parcelDefaultsFor(f.s, user(phones))).toEqual({});
    expect(shopSettingsFor(f.s, user(phones))).toMatchObject({ contactName: "عمر", defaults: {} });
    for (const id of [owner, admin, finance, approver, dispatch, driver]) {
      expect(parcelDefaultsFor(f.s, user(id)), id).toEqual({});
      expect(shopSettingsFor(f.s, user(id)), id).toBeNull();
      f.blocked(id, save, "not_allowed");
    }
  });

  it("stops with the shop's own access", () => {
    const f = fixture();
    f.run(shop, save);
    f.run(admin, { type: "saveShop", shop: { ...own(f), status: "suspended" } });
    f.blocked(shop, save, "not_allowed");
    expect(shopSettingsFor(f.s, user(shop))).toBeNull();
    expect(parcelDefaultsFor(f.s, user(shop))).toEqual({});
  });

  it.each<[string, Partial<Extract<Command, { type: "saveShopSettings" }>>, Parameters<ReturnType<typeof fixture>["blocked"]>[2]]>([
    ["no contact name", { contactName: "  " }, "missing_field"],
    ["a bad phone", { phone: "0591234" }, "bad_phone"],
    ["a bad WhatsApp number", { whatsapp: "0591234" }, "bad_phone"],
    ["an unknown size", { defaults: { size: "huge" as "large" } }, "missing_field"],
    ["an unknown payment type", { defaults: { payment: "later" as "prepaid" } }, "missing_field"],
    ["an unknown vehicle", { defaults: { vehicles: ["car", "horse" as VehicleKind] } }, "missing_field"],
    ["a town from another area", { defaults: { town: { ...town, areaId: "dura" } } }, "area_unavailable"],
    ["an unknown area", { defaults: { town: { ...town, areaId: "nowhere" } } }, "area_unavailable"],
  ])("refuses %s and saves nothing", (_, change, code) => {
    const f = fixture();
    const before = f.s;
    f.blocked(shop, { ...save, ...change }, code);
    expect(f.s).toBe(before);
  });

  it("can take a usual choice away again", () => {
    const f = fixture();
    f.run(shop, save);
    f.run(shop, { ...save, defaults: { size: "medium", vehicles: [], fragile: false } });
    expect(own(f).defaults).toEqual({ size: "medium" });
  });

  it("keeps vehicles in one order, whichever was picked first", () => {
    const f = fixture();
    f.run(shop, { ...save, defaults: { vehicles: ["van", "car", "van"] } });
    expect(own(f).defaults).toEqual({ vehicles: ["car", "van"] });
  });

  it("records only what changed, and nothing when nothing did", () => {
    const f = fixture();
    f.run(shop, { ...save, contactName: "سمير", phone: "0599 000 001", defaults: { size: "large" } });
    expect(f.s.audit).toHaveLength(1);
    expect(f.s.audit[0]).toMatchObject({
      by: shop, action: "saveShopSettings", subject: { kind: "shop", id: "shop-shoes" },
      before: '{"size":null}', after: '{"size":"large"}',
    });
    f.run(shop, { ...save, defaults: { size: "large", town } });
    expect(JSON.parse(f.s.audit[1].before!)).toEqual({ contactName: "سمير", phone: "0599000001", town: null });
    expect(JSON.parse(f.s.audit[1].after!)).toEqual({ contactName: "Huda", phone: "0569000123", town });
    const same = f.s;
    f.run(shop, { ...save, defaults: { size: "large", town } });
    expect(f.s).toBe(same);
  });

  it("survives staff editing the same shop", () => {
    const f = fixture();
    f.run(shop, { ...save, whatsapp: "+962790000088" });
    // The staff form sends these fields and no others.
    const { id, name, address, contactName, phone, whatsapp, at, status, payoutAccount } = own(f);
    f.run(admin, { type: "saveShop", shop: { id, name, address, contactName, phone, whatsapp, at, status,
      payoutAccount: { ...payoutAccount, last4: "0009" } } });
    expect(own(f).payoutAccount.last4).toBe("0009");
    expect(own(f)).toMatchObject({ whatsapp: "+962790000088", defaults });
  });
});

describe("the usual town", () => {
  it("is left out while its area is paused, and comes back after", () => {
    const f = fixture();
    f.run(shop, save);
    f.run(dispatch, { type: "pauseArea", areaId: "hebron", reason: "Weather" });
    expect(parcelDefaultsFor(f.s, user(shop))).toEqual({ ...defaults, town: undefined });
    // The page still shows it, so saving something else does not lose it.
    const settings = shopSettingsFor(f.s, user(shop))!;
    expect(settings.defaults.town).toEqual(town);
    f.run(shop, { type: "saveShopSettings", ...settings, contactName: "Omar" });
    f.run(dispatch, { type: "resumeArea", areaId: "hebron" });
    expect(parcelDefaultsFor(f.s, user(shop)).town).toEqual(town);
  });

  it.each([
    ["the town is no longer served", { localities: [{ en: "Hebron", ar: "الخليل" }] }],
    ["the area is closed", { active: false }],
  ])("is dropped when %s, without blocking the next save", (_, change) => {
    const f = fixture();
    f.run(shop, save);
    f.run(admin, { type: "saveArea", area: { ...f.s.areas.find(a => a.id === "hebron")!, ...change } });
    expect(parcelDefaultsFor(f.s, user(shop)).town).toBeUndefined();
    const settings = shopSettingsFor(f.s, user(shop))!;
    expect(settings.defaults.town).toBeUndefined();
    f.run(shop, { type: "saveShopSettings", ...settings, contactName: "Omar" });
    expect(own(f)).toMatchObject({ contactName: "Omar", defaults: { size: "medium" } });
  });
});
