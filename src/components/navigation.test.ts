import { describe, expect, it } from "vitest";
import { can, createSeedState, exceptionsFor, searchParcels, type Command } from "@/domain";
import { orderedProblems } from "@/features/dispatch/ExceptionsScreen";
import { frameNav } from "./frameNav";
import { destinations, landingPath, navigation, parcelHref, workspaceFor } from "./navigation";

const now = new Date("2026-12-26T09:00:00Z");
let id = 0;
const state = createSeedState({ now: () => now, newId: () => String(++id) });
const user = (name: string) => state.users.find(person => person.id === "u-" + name)!;
const menuFor = (name: string, path: string) => workspaceFor(state, user(name), path, now);
const grants = (...commands: Command["type"][]) => (name: Command["type"]) => commands.includes(name);

const dispatch = ["Today", "Parcels", "Problems", "Karam", "Dana", "Tariq"];
const driver = ["Overview", "Paths to Opportunity", "Deliveries", "Parcels", "End shift"];
const shop = ["Overview", "Shipments", "Services", "Customers", "Sales reports", "Payouts"];
const money = ["/office/money", "/office/close", "/office/settlements"];
const settings = ["/office/users", "/office/shops", "/office/rates", "/office/history"];

const menus = [
  ["owner", "/dispatch", [...dispatch, "Reports", "Money", "Settings"], ["Today", "Map", "Problems", "Money"]],
  ["dispatch", "/dispatch", dispatch, ["Today", "Map", "Problems", "Parcels"]],
  ["finance", "/office/money", ["Money"], ["Money"]],
  ["approver", "/office/settlements", ["Money"], ["Money"]],
  ["admin", "/office/users", ["Money", "Settings"], ["Money", "Settings"]],
  ["driver-1", "/driver", driver, driver],
  ["shop-shoes", "/shop", shop, ["Overview", "Shipments", "New parcel"]],
] as const;

describe("role menus", () => {
  it.each(menus)("%s starts on an allowed page with the right sidebar and phone tabs", (name, home, sidebar, phone) => {
    expect(landingPath(user(name).roles)).toBe(home);
    const menu = menuFor(name, home);
    expect(menu.permitted).toBe(true);
    const { tabs, sections } = frameNav(menu, "en");
    const links = sections.flatMap(s => s.items);
    expect(links.map(i => i.label)).toEqual(sidebar);
    expect(tabs.map(i => i.label)).toEqual(phone);
    for (const { href } of [...links, ...tabs]) expect(menuFor(name, href).permitted, href).toBe(true);
    expect(links.filter(item => item.active)).toHaveLength(1);
  });

  it("preserves both workspaces and keeps each driver scoped", () => {
    const menu = navigation("/shop/shipments/ABU-001/edit", ["merchant", "driver"], grants("createParcel", "endShift"));
    expect(menu.current?.href).toBe("/shop/shipments");
    expect(menu.visible.map(item => item.href)).toEqual([
      "/driver", "/driver?view=deliveries", "/driver?view=available", "/driver?view=parcels", "/driver/shift", "/shop", "/shop/shipments",
      "/shop/customers", "/shop/reports", "/shop/services", "/shop/returns", "/shop/new", "/shop/payouts",
    ]);
    expect(menu.permitted).toBe(true);
    expect(menuFor("driver-1", "/driver").drivers).toEqual([]);
  });

  it("only offers a tab bar when there is a choice", () => {
    for (const href of money) {
      for (const name of ["owner", "finance"]) expect(menuFor(name, href).tabs.map(t => t.href)).toEqual(money);
      for (const name of ["approver", "admin"]) expect(menuFor(name, href).tabs).toEqual([]);
    }
    for (const href of settings) {
      for (const name of ["owner", "admin"]) expect(menuFor(name, href).tabs.map(t => t.href)).toEqual(settings);
    }
    expect(frameNav(menuFor("approver", "/office"), "ar").tabs[0].href).toBe("/office/settlements");
    expect(frameNav(menuFor("admin", "/office"), "ar").tabs[0].href).toBe("/office/money");
  });
});

const operators = ["owner", "dispatch"];
const administrators = ["owner", "admin"];
const merchants = ["shop-shoes"];
const drivers = ["driver-1"];
const addresses: [string, string, string[]][] = [
  ["/dispatch", "Today", operators],
  ["/dispatch?view=map", "Today", operators],
  ["/dispatch?driver=u-driver-1", "Karam", operators],
  ["/dispatch/manifest/u-driver-2", "Dana", operators],
  ["/dispatch/parcels", "Parcels", operators],
  ["/dispatch/parcels/ABU-1020", "Parcels", operators],
  ["/dispatch/import", "Parcels", operators],
  ["/dispatch/exceptions", "Problems", operators],
  ["/office", "home", ["owner", "finance", "approver", "admin"]],
  ["/office/reports", "Reports", ["owner"]],
  ["/office/money", "Money", ["owner", "admin", "finance"]],
  ["/office/close", "Money", ["owner", "finance"]],
  ["/office/settlements", "Money", ["owner", "finance", "approver"]],
  ["/office/users", "Settings", administrators],
  ["/office/shops", "Settings", administrators],
  ["/office/rates", "Settings", administrators],
  ["/office/history", "Settings", administrators],
  ["/driver", "Overview", drivers],
  ["/driver?view=deliveries", "Deliveries", drivers],
  ["/driver?view=overview", "Overview", drivers],
  ["/driver?view=available", "Paths to Opportunity", drivers],
  ["/driver?view=parcels", "Parcels", drivers],
  ["/driver/shift", "End shift", drivers],
  ["/driver/stops/ABU-1020", "Deliveries", drivers],
  ["/driver/stops/ABU-1020/complete", "Deliveries", drivers],
  ["/shop", "Overview", merchants],
  ["/shop/customers", "Customers", merchants],
  ["/shop/reports", "Sales reports", merchants],
  ["/shop/services", "Services", merchants],
  ["/shop/settings", "Overview", merchants],
  ["/shop/shipments", "Shipments", merchants],
  ["/shop/shipments/ABU-1031", "Shipments", merchants],
  ["/shop/shipments/ABU-1031/edit", "Shipments", merchants],
  ["/shop/shipments/ABU-1031/label", "Shipments", merchants],
  ["/shop/returns", "Shipments", merchants],
  ["/shop/payouts", "Payouts", merchants],
  ["/shop/new", "Shipments", merchants],
];

describe("bookmarks and permissions", () => {
  it("lets dispatch and administrators open a profile without granting extra tabs", () => {
    for (const path of ["/dispatch/buyers/ABU-1020", "/office/shops/shop-shoes"]) {
      for (const [name] of menus) {
        const menu = menuFor(name, path);
        expect(menu.permitted).toBe(["owner", "admin", "dispatch"].includes(name));
        if (name === "dispatch") {
          expect(menu.active).toBe("find");
          expect(menu.tabs).toEqual([]);
        }
        if (name === "admin") expect(menu.active).toBe("settings");
      }
    }
    expect(menuFor("shop-shoes", "/shop/settings")).toMatchObject({ current: { label: "shopSettings" }, tabs: [] });
    expect(menuFor("dispatch", "/office/shops").permitted).toBe(false);
    expect(menuFor("admin", "/dispatch/parcels").permitted).toBe(false);
  });

  it.each(addresses)("highlights the parent of %s and refuses every other role", (url, parent, permitted) => {
    const path = url + (url.includes("?") ? "&" : "?") + "q=ABU";
    for (const [name] of menus) {
      const menu = menuFor(name, path);
      const links = frameNav(menu, "en").sections.flatMap(s => s.items);
      const active = links.filter(link => link.active).map(link => link.label);
      const label = parent === "home" ? name === "owner" ? "Today" : name === "admin" ? "Settings" : "Money" : parent;
      expect(menu.permitted, name).toBe(permitted.includes(name));
      expect(active, name).toEqual(menu.permitted ? [label] : []);
      expect(menu.visible.includes(menu.current!), name).toBe(menu.permitted);
      if (!menu.permitted) expect(menu.tabs).toEqual([]);
    }
  });

  it("covers every command destination and retains its own grant", () => {
    for (const item of destinations) {
      const entry = addresses.find(([path]) => item.href === path)!;
      expect(entry, item.href).toBeDefined();
      for (const [name] of menus) {
        const actor = { kind: "user", userId: user(name).id } as const;
        const menu = navigation(item.href, user(name).roles, command => can(state, actor, command));
        expect(menu.current).toBe(item);
        expect(menu.visible.includes(item)).toBe(entry[2].includes(name));
      }
    }
    expect(navigation("/dispatch/import", ["dispatcher"], grants("assignParcels")).permitted).toBe(false);
    expect(navigation("/shops", ["merchant"], grants("createParcel")).permitted).toBe(false);
  });

  it("highlights just New parcel in the phone bar when creating a shipment", () => {
    const { tabs } = frameNav(menuFor("shop-shoes", "/shop/new"), "ar");
    expect(tabs.filter(t => t.active).map(t => t.href)).toEqual(["/shop/new"]);
  });

  it("activates only Map on phones, even with a day query before the view", () => {
    const menu = menuFor("dispatch", "/dispatch?day=2026-12-26&view=map");
    const { tabs } = frameNav(menu, "ar");
    expect(tabs.filter(t => t.active).map(t => t.label)).toEqual(["الخريطة"]);
  });
});

describe("work waiting for this person", () => {
  it("counts unresolved work without counting all people, parcels, shops or runs", () => {
    const problems = orderedProblems(exceptionsFor(state, { kind: "user", userId: "u-dispatch" }, now));
    expect(menuFor("dispatch", "/dispatch").counts).toEqual({ exceptions: problems.length });
    expect(menuFor("admin", "/office/users").counts).toEqual({});
    expect(menuFor("shop-shoes", "/shop").counts).toEqual({ shipments: 1 });
    expect(menuFor("driver-1", "/driver").counts.stops).toBeGreaterThan(0);
  });

  it("counts only actionable approvals, transfers, preparations and handovers", () => {
    const owner = menuFor("owner", "/office/money");
    expect(owner.tasks).toEqual({ shortages: 1, matchQueue: 1, prepareQueue: 3, approveQueue: 1, sendQueue: 1 });
    expect(owner.counts.money).toBe(7);
    expect(menuFor("finance", "/office/money").counts.money).toBe(6);
    expect(menuFor("approver", "/office/settlements").counts.money).toBe(1);
    const own = { ...state, payouts: state.payouts.map(p => ({ ...p, preparedBy: "u-owner" })) };
    expect(workspaceFor(own, user("owner"), "/office", now).counts.money).toBe(6);
    expect(workspaceFor({ ...state, payouts: [] }, user("approver"), "/office", now).counts).toEqual({});
  });

  it("counts drivers waiting for approval for the people who can approve them", () => {
    const asked = { ...state, users: [...state.users, { ...user("driver-1"), id: "u-new", status: "pending" as const }] };
    const waiting = (name: string) => workspaceFor(asked, user(name), landingPath(user(name).roles), now).counts.settings;
    for (const name of administrators) expect(waiting(name), name).toBe(1);
    for (const name of ["dispatch", "finance", "driver-1", "shop-shoes"]) expect(waiting(name), name).toBeUndefined();
  });

  it("links scoped matches to the right workspace, with an office-only dialog fallback", () => {
    const shop = user("shop-shoes");
    const actor = { kind: "user", userId: shop.id } as const;
    const [parcel] = searchParcels(state, actor, "ABU");
    const menu = workspaceFor(state, shop, "/shop", now);
    for (const query of [parcel.id, parcel.buyer.name, parcel.buyer.phone!, parcel.invoiceNumber]) {
      expect(searchParcels(state, actor, query).some(p => p.id === parcel.id)).toBe(true);
    }
    const other = { kind: "user", userId: user("shop-home").id } as const;
    expect(searchParcels(state, other, parcel.id)).toEqual([]);
    expect(parcelHref(parcel, shop, menu)).toBe("/shop/shipments/" + parcel.id);
    const finance = user("finance");
    expect(parcelHref(parcel, finance, workspaceFor(state, finance, "/office", now))).toBeNull();
  });
});
