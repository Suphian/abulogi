import { describe, expect, it } from "vitest";
import { admin, approver, create, dispatch, driver, finance, fixture, other, owner, proof, receipt,
  shop, user, window } from "./fixtures";
import { buyerView, execute, parcelFor, trackFor, type Actor, type ParcelPhoto } from "./index";
import { photosFor, scopePhotos } from "./photos";

const parcelId = "ABU-1";
const add = { type: "addParcelPhoto", parcelId, stage: "delivery", photoId: "photo-1" } as const;

describe("parcel photos", () => {
  it.each([shop, driver, dispatch, admin, owner])("records only metadata and attributes the event for %s", id => {
    const f = fixture();
    f.out();
    expect(f.parcel()).not.toHaveProperty("photos");
    const before = f.parcel();
    const state = f.run(id, add);
    const photo = { id: add.photoId, by: id, at: f.now.toISOString(), stage: add.stage };
    expect(f.parcel().photos).toEqual([photo]);
    expect(f.parcel().history.at(-1)).toMatchObject({ track: "parcel", type: "photo_added", by: id, at: photo.at });
    expect(f.parcel()).toEqual({ ...before, photos: [photo], history: f.parcel().history });
    for (const viewer of [shop, driver, dispatch, admin, owner]) {
      const view = photosFor(state, user(viewer), parcelId);
      expect(view?.items[0]).toMatchObject(photo);
      expect(view?.events[0]).toMatchObject({ type: "photo_added", name: state.users.find(u => u.id === id)!.name });
    }
    f.run(id, { ...add, photoId: "photo-2", stage: "problem" });
    expect(f.parcel().photos?.map(p => p.id)).toEqual(["photo-1", "photo-2"]);
    f.blocked(id, add, "duplicate_reference");
  });

  it("rejects other shops and drivers, money roles and buyer links for both reads and writes", () => {
    const f = fixture();
    f.out();
    const token = f.parcel().buyerToken;
    const buyer: Actor = { kind: "buyer", token };
    const before = buyerView(f.s, token);
    f.run(driver, add);
    for (const id of [other, "u-shop-phones", finance, approver, "u-suspended"]) {
      const actor = user(id);
      f.blocked(actor, { ...add, photoId: id }, id === other || id === "u-shop-phones" ? "not_found" : "not_allowed");
      expect(photosFor(f.s, actor, parcelId)).toBeNull();
      const read = parcelFor(scopePhotos(f.s, actor), actor, parcelId);
      expect(read?.photos).toBeUndefined();
      expect(read?.history.some(e => e.type === "photo_added")).toBeFalsy();
    }
    f.blocked(buyer, add, "not_allowed");
    expect(photosFor(f.s, buyer, parcelId)).toBeNull();
    expect(buyerView(f.s, token)).toEqual(before);
    expect(trackFor(f.s, buyer, parcelId)).toEqual(before?.track);
  });

  it("keeps a dispatcher inside their area even when they also have finance access", () => {
    const f = fixture();
    f.out();
    f.run(driver, add);
    const state = structuredClone(f.s);
    const limited = state.users.find(u => u.id === dispatch)!;
    limited.areaIds = ["dura"];
    limited.roles.push("finance");
    expect(photosFor(state, user(dispatch), parcelId)).toBeNull();
    expect(execute(state, user(dispatch), add, f.env)).toMatchObject({ error: { code: "not_found" } });
  });

  it("changes driver access at the scan, hub, second departure and delivery", () => {
    const f = fixture();
    f.run(shop, create);
    f.run(shop, { ...add, stage: "pickup" });
    f.run(dispatch, { type: "confirmParcel", parcelId, window });
    const assign = (userId: string) => f.run(dispatch, { type: "assignParcels", parcelIds: [parcelId],
      assignee: { kind: "driver", userId } });
    const read = (id: string) => photosFor(f.s, user(id), parcelId);
    assign(driver);
    expect(read(driver)).toEqual({ pickup: true, items: [], events: [] });
    f.blocked(driver, add, "not_found");
    f.run(driver, { type: "markPickedUp", parcelId });
    expect(read(driver)?.items).toHaveLength(1);
    f.run(driver, { type: "arriveAtHub", parcelIds: [parcelId] });
    expect(read(driver)).toBeNull();
    f.blocked(driver, add, "not_found");
    assign(other);
    expect(read(other)).toBeNull();
    f.run(other, { type: "startDelivery", parcelIds: [parcelId] });
    expect(read(other)?.items).toHaveLength(1);
    expect(read(driver)).toBeNull();
    f.run(other, { type: "completeDelivery", parcelId, ...proof, receipt });
    expect(read(other)).toBeNull();
    f.blocked(other, add, "not_found");
    expect(read(shop)?.items).toHaveLength(1);
  });

  it("rejects blank ids and unknown stages without an event", () => {
    const f = fixture();
    f.out();
    f.blocked(shop, { ...add, photoId: " " }, "missing_field");
    f.blocked(shop, { ...add, stage: "other-value" as ParcelPhoto["stage"] }, "missing_field");
    expect(f.parcel().photos).toBeUndefined();
    expect(f.parcel().history.at(-1)?.type).toBe("out_for_delivery");
  });
});
