import { describe, expect, it } from "vitest";
import { createSeedState, type Actor } from "@/domain";
import { searchLocalizedParcels } from "./parcelSearch";

let sequence = 0;
const state = createSeedState({
  now: () => new Date("2026-12-26T10:00:00Z"), newId: () => String(++sequence),
});
const dispatch: Actor = { kind: "user", userId: "u-dispatch" };
const find = (query: string, actor = dispatch) => searchLocalizedParcels(state, actor, query).map(p => p.id);

describe("parcel search", () => {
  it.each([
    ["Huda", "هدى"], ["Across from the bakery", "مقابل المخبز"],
  ])("matches the same visible parcels for %s and %s", (en, ar) => {
    expect(find(en)).toContain("ABU-1001");
    expect(find(ar)).toEqual(find(en));
  });

  it("supports fragments and existing phone and invoice searches in either storage language", () => {
    const copy = structuredClone(state);
    copy.parcels[0].buyer.name = "Huda";
    for (const query of ["HUD", "هد", "INV-201", copy.parcels[0].buyer.phone!]) {
      expect(searchLocalizedParcels(copy, dispatch, query).map(p => p.id)).toContain("ABU-1001");
    }
  });

  it("does not match what older parcels say is inside, because no screen shows it", () => {
    const older = { ...state, parcels: state.parcels.map(p => ({ ...p, contents: "Blue lamp" })) };
    expect(searchLocalizedParcels(older, dispatch, "blue lamp")).toEqual([]);
  });

  it("cannot find a different shop’s orders or a driver’s redacted buyer", () => {
    const shop: Actor = { kind: "user", userId: "u-shop-phones" };
    const driver: Actor = { kind: "user", userId: "u-driver-1" };
    for (const term of ["هدى", "Huda"]) {
      expect(find(term, shop)).not.toContain("ABU-1001");
      expect(find(term, driver)).not.toContain("ABU-1001");
    }
  });
});
