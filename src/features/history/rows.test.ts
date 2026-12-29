import { describe, expect, it } from "vitest";
import { admin, dispatch, driver, fixture, owner, shop, user } from "@/domain/fixtures";
import { describeChange } from "./changes";
import { filterRows, historyCsv, historyRows } from "./rows";
import { sentences } from "./strings";

describe("settings history", () => {
  it("returns neither history nor CSV rows to an unauthorized reader", () => {
    const f = fixture(true);
    for (const actor of [null, user(dispatch), user(shop), user(driver), user("u-suspended")]) {
      const rows = historyRows(f.s, actor, "en");
      expect(rows).toEqual([]);
      expect(historyCsv(rows, "en")).not.toContain("ABU-");
    }
  });

  it("still displays history when a saved action has been retired", () => {
    const { s } = fixture(true);
    const saved = JSON.parse(JSON.stringify(s));
    saved.audit.push({ ...saved.audit[0], action: "retired" });
    expect(historyRows(saved, user(owner), "ar")).toEqual(historyRows(s, user(owner), "ar"));
  });

  it("names a person and the affected record in both languages and searches locally", () => {
    const f = fixture(true);
    for (const text of Object.values(sentences)) {
      expect(text.en).toMatch(/\{who\}.*[a-z]/);
      expect(text.ar).toMatch(/[ء-ي]/);
    }
    const rows = historyRows(f.s, user(owner), "en");
    expect(rows.length).toBe(f.s.audit.length);
    expect(rows.map(r => r.at)).toEqual(rows.map(r => r.at).sort().reverse());
    const changes = filterRows(rows, dispatch, "area", "Hala Yatta", "en");
    expect(changes).toHaveLength(1);
    expect(changes[0].sentence).toContain("paused Yatta");
    expect(changes[0].href).toBe("/office/rates?area=yatta");
    expect(historyCsv(changes, "en")).not.toContain("ABU-");
    expect(rows.find(row => row.kind === "issue")?.href).toMatch(/^\/dispatch\/parcels\/ABU-/);
    const arabic = historyRows(f.s, user(admin), "ar");
    expect(arabic.find(row => row.kind === "issue")?.href).toMatch(/^\/office\/money\?parcel=ABU-/);
    for (const row of arabic) expect(row.sentence.replace(/ABU-\d+/g, "")).not.toMatch(/[a-z{}]/i);
    expect(filterRows(arabic, "", "area", "يطا", "ar")).toHaveLength(1);
  });

  it("shows the recorded values, translates scope and settings, and handles cut-off snapshots", () => {
    const f = fixture();
    const s = f.s.shops[0];
    f.run(admin, { type: "saveShop", shop: { ...s, payoutAccount: { ...s.payoutAccount, last4: "0009" } } });
    f.run(admin, { type: "saveSettings", settings: { ...f.s.settings, returnFeeAgorot: 1250, allowPartPayment: false } });
    const [settings, store] = historyRows(f.s, user(owner), "ar");
    expect(settings.after).toContain("₪12.50");
    expect(settings.after).not.toMatch(/[a-z]/i);
    expect(store.changed).toBe(true);
    expect(store.before).toContain("0001");
    expect(store.after).toContain("0009");
    expect(store.after).not.toContain("Demo Bank");
    expect(describeChange("changeRoles", "dispatcher, yatta", "en", new Map([["yatta", "Yatta"]])))
      .toBe("Dispatcher · Yatta");
    expect(describeChange("saveSettings", 'openFrom="07:00", carrierName={"en":', "en", new Map()))
      .toContain("Details incomplete");
  });

  it("shows what a shop changed in its own settings, in either language", () => {
    const f = fixture();
    f.run(shop, { type: "saveShopSettings", contactName: "عمر", phone: "0569000123", whatsapp: "+962790000088", defaults: {
      size: "medium", vehicles: ["car", "van"], fragile: true, payment: "prepaid",
      town: { areaId: "hebron", locality: { en: "Ein Sara", ar: "عين سارة" } },
    } });
    const [english] = historyRows(f.s, user(owner), "en");
    expect(english).toMatchObject({ kind: "shop", changed: true });
    expect(english.sentence).toContain("updated the settings of shop");
    for (const text of ["Contact name Sameer", "0599000001", "WhatsApp Not set", "Size Not set", "Fragile No", "Town Not set"]) {
      expect(english.before).toContain(text);
    }
    for (const text of ["Contact name Omar", "0569000123", "+962790000088", "Size Medium", "Vehicle Car or van", "Fragile Yes",
      "Payment Prepaid", "Town Ein Sara"]) {
      expect(english.after).toContain(text);
    }
    const [arabic] = historyRows(f.s, user(owner), "ar");
    expect(arabic.after).toContain("عين سارة");
    expect([arabic.sentence, arabic.before, arabic.after].join()).not.toMatch(/[a-z{}]/i);
    expect(describeChange("saveShopSettings", '{"size":"med', "en", new Map())).toBe("Details incomplete");
  });
});
