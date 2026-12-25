import { describe, expect, it } from "vitest";
import { createSeedState, dayBoard, dayOf, searchParcels, type Command } from "@/domain";
import { frameNav } from "./frameNav";
import { navigation, parcelHref, workspaceFor } from "./navigation";

function grants(...commands: Command["type"][]) {
  return (name: Command["type"]) => commands.includes(name);
}

describe("workspace links and direct navigation", () => {
  it("keeps a finance page hidden even when the office home is available", () => {
    const menu = navigation("/office/close", ["payout_approver"], grants("approvePayout"));
    expect(menu.visible.map(item => item.href)).toEqual(["/office", "/office/settlements"]);
    expect(menu.permitted).toBe(false);
  });

  it("limits reports to owners", () => {
    expect(navigation("/office/reports", ["admin"], grants("inviteUser")).permitted).toBe(false);
    expect(navigation("/office/reports", ["owner"], grants()).permitted).toBe(true);
  });

  it("includes both of a person's workspaces and selects the deepest link", () => {
    const menu = navigation("/shop/shipments/ABU-001/edit", ["merchant", "driver"],
      grants("createParcel", "endShift"));
    expect(menu.visible.map(item => item.href)).toEqual([
      "/driver", "/driver?view=parcels", "/driver/shift", "/shop", "/shop/new", "/shop/shipments", "/shop/returns", "/shop/payouts",
    ]);
    expect(menu.current?.href).toBe("/shop/shipments");
    expect(menu.permitted).toBe(true);
  });

  it.each([
    ["/dispatch/manifest/driver", "/dispatch", "assignParcels"],
    ["/dispatch/parcels/ABU-001", "/dispatch/parcels", "assignParcels"],
    ["/driver/stops/ABU-001/complete", "/driver", "endShift"],
    ["/shop/shipments/ABU-001/label", "/shop/shipments", "createParcel"],
  ] as const)("protects %s with its own workspace grant", (path, href, command) => {
    expect(navigation(path, [], grants()).permitted).toBe(false);
    const menu = navigation(path, [], grants(command));
    expect(menu.current?.href).toBe(href);
    expect(menu.permitted).toBe(true);
  });

  it("does not treat a similar prefix as a workspace", () => {
    expect(navigation("/shops", ["merchant"], grants("createParcel")).permitted).toBe(false);
  });
});

describe("live navigation", () => {
  const now = new Date("2026-12-26T09:00:00Z");
  let id = 0;
  const state = createSeedState({ now: () => now, newId: () => String(++id) });
  const user = (name: string) => state.users.find(person => person.id === "u-" + name)!;

  it.each(["owner", "admin", "finance", "approver", "shop-shoes", "dispatch", "driver-1"])(
    "checks money access and reserves room for More for %s", name => {
      const menu = workspaceFor(state, user(name), "/office/money", now);
      expect(menu.permitted).toBe(["owner", "admin", "finance"].includes(name));
      const { tabs, sections } = frameNav(menu, "en", null, false);
      expect(tabs.length).toBeLessThanOrEqual(4);
      expect(tabs.length).toBeGreaterThan(0);
      if (name === "driver-1") expect(tabs.map(item => item.href))
        .toEqual(["/driver", "/driver?view=parcels", "/driver/shift"]);
      if (name === "owner") {
        expect(sections.find(s => s.key === "office")?.items.map(i => i.label))
          .toEqual(["Money", "Daily close", "Settlements", "Reports"]);
      }
    },
  );

  it("shows the live board counts and scoped driver runs", () => {
    const dispatcher = user("dispatch");
    const board = dayBoard(state, { kind: "user", userId: dispatcher.id }, dayOf(now), now)!;
    const menu = workspaceFor(state, dispatcher, "/dispatch?view=hub", now);
    const { sections } = frameNav(menu, "en", null, false);
    expect(sections.map(s => s.key)).toEqual(["dispatch", "drivers", "tools"]);
    expect(sections[0].items.map(i => i.label)).toEqual(["Today", "Pickups", "At the hub", "Problems"]);
    expect(sections[0].items[2]).toMatchObject({ count: board.atHub.length, active: true });
    expect(menu.drivers.map(d => d.left)).toEqual(board.runs.filter(r => r.who.kind === "driver").map(r => r.left));
    expect(sections[2].items.map(i => i.label)).toEqual(["Find a parcel", "Carrier results"]);
  });

  it("links scoped matches to the right workspace, with an office-only dialog fallback", () => {
    const shop = user("shop-shoes");
    const actor = { kind: "user", userId: shop.id } as const;
    const [parcel] = searchParcels(state, actor, "ABU");
    const menu = workspaceFor(state, shop, "/shop", now);
    for (const query of [parcel.id, parcel.buyer.name, parcel.buyer.phone, parcel.invoiceNumber]) {
      expect(searchParcels(state, actor, query).some(p => p.id === parcel.id)).toBe(true);
    }
    const other = { kind: "user", userId: user("shop-home").id } as const;
    expect(searchParcels(state, other, parcel.id)).toEqual([]);
    expect(parcelHref(parcel, shop, menu)).toBe("/shop/shipments/" + parcel.id);
    const finance = user("finance");
    expect(parcelHref(parcel, finance, workspaceFor(state, finance, "/office", now))).toBeNull();
  });
});
