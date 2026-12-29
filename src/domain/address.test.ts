import { describe, expect, it } from "vitest";
import { create, dispatch, draft, driver, fixture, shop, user, window } from "./fixtures";
import { buyerView, createSeedState, execute, manifestCsv, parcelFor, type Buyer } from "./index";

const parcelId = "ABU-1";
const pin = { lat: 31.5334, lng: 35.0991 };
const to = (buyer: Partial<Buyer>) => ({ ...draft, buyer: { ...draft.buyer, ...buyer } });

describe("a landmark", () => {
  it("is needed when there is no pin", () => {
    const f = fixture();
    for (const landmark of ["", "  "]) {
      expect(execute(f.s, user(shop), { ...create, draft: to({ landmark }) }, f.env))
        .toMatchObject({ ok: false, error: { code: "missing_field", field: "landmark" } });
    }
  });

  it("can be left out with a pin, and is kept when given", () => {
    const f = fixture();
    f.run(shop, { ...create, draft: to({ landmark: "  ", mapPin: pin }) });
    expect(f.parcel().buyer).toMatchObject({ landmark: "", mapPin: pin });
    f.run(shop, { type: "editParcel", parcelId, draft: to({ landmark: " Book shop ", mapPin: pin }) });
    expect(f.parcel().buyer.landmark).toBe("Book shop");
  });

  it("is still needed when the pin is not a real position", () => {
    const f = fixture();
    expect(execute(f.s, user(shop), { ...create, draft: to({ landmark: "", mapPin: { lat: 91, lng: 35 } }) }, f.env))
      .toMatchObject({ ok: false, error: { code: "missing_field", field: "mapPin" } });
  });

  it("is needed again when an edit takes the pin away", () => {
    const f = fixture();
    f.run(shop, { ...create, draft: to({ landmark: "", mapPin: pin }) });
    f.blocked(shop, { type: "editParcel", parcelId, draft: to({ landmark: "" }) }, "missing_field");
    f.run(shop, { type: "editParcel", parcelId, draft });
    expect(f.parcel().buyer.mapPin).toBeUndefined();
  });
});

it("puts the pin on the driver's printed list when there is no landmark", () => {
  const list = (buyer: Partial<Buyer>) => {
    const f = fixture();
    f.out(to(buyer));
    return manifestCsv(f.s, user(dispatch), driver, window.day);
  };
  expect(list({ landmark: "", mapPin: pin })).toContain('"31.53340, 35.09910"');
  expect(list({ mapPin: pin })).toContain("Book shop");
  expect(list({ mapPin: pin })).not.toContain("31.53340");
});

describe("parcels saved before the form asked for a weight", () => {
  it("still open, and an edit adds the weight without touching what was stored", () => {
    const f = fixture();
    f.run(shop, create);
    const state = structuredClone(f.s);
    delete state.parcels[0].weightGrams;
    state.parcels[0].contents = "Blue lamp";
    expect(parcelFor(state, user(shop), parcelId)).toMatchObject({ contents: "Blue lamp", size: "small" });
    const edited = execute(state, user(shop), { type: "editParcel", parcelId, draft }, f.env);
    expect(edited.ok && edited.value.parcels[0]).toMatchObject({ contents: "Blue lamp", weightGrams: 900 });
  });

  it("never tell the buyer or the driver what is inside", () => {
    const f = fixture();
    const id = f.out();
    const state = { ...f.s, parcels: f.s.parcels.map(p => ({ ...p, contents: "Blue lamp" })) };
    expect(JSON.stringify(buyerView(state, f.parcel(id).buyerToken))).not.toContain("Blue lamp");
    expect(buyerView(state, f.parcel(id).buyerToken)).toMatchObject({ size: "small", weightGrams: 900 });
    expect(JSON.stringify(parcelFor(state, user(driver), id))).not.toContain("Blue lamp");
  });
});

it("gives every sample parcel a size and a weight, and says nothing about what is inside", () => {
  let id = 0;
  const seed = createSeedState({ now: () => new Date("2026-12-26T09:00:00Z"), newId: () => String(++id) });
  for (const p of seed.parcels) {
    expect(p.weightGrams, p.id).toBeGreaterThan(0);
    expect(p, p.id).not.toHaveProperty("contents");
  }
});
