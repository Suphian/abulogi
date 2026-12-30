import {
  boardStatusFor, can, dayBoard, dayOf, exceptionsFor, homePathFor, parcelsFor, payableParcels, payoutLineFor, payoutsFor, remittancesFor,
  runFor, shopsFor, usersFor, type AppState, type Command, type Parcel, type Role, type User,
} from "@/domain";
import { orderedProblems } from "@/features/dispatch/ExceptionsScreen";
import type { IconName } from "@/ui/icons";
import type { screens } from "./strings";

type Page = keyof typeof screens;
type Destination = {
  href: string;
  label: Page;
  icon: IconName;
  // Pages keep their own URLs and grants even when they share a menu entry.
  parent?: Page;
  access: readonly Command["type"][] | "owner";
};

const shop = ["createParcel"] as const;
const dispatch = ["assignParcels"] as const;
const driver = ["endShift"] as const;

export const destinations: Destination[] = [
  { href: "/dispatch", label: "route", icon: "calendar", access: dispatch },
  { href: "/dispatch/parcels", label: "find", icon: "parcelSearch", access: dispatch },
  { href: "/dispatch/exceptions", label: "exceptions", icon: "exceptions", access: dispatch },
  { href: "/dispatch?view=map", label: "map", parent: "route", icon: "map", access: dispatch },
  { href: "/dispatch/import", label: "importReport", parent: "find", icon: "importReport", access: ["importCarrierReport"] },

  { href: "/office", label: "officeHome", icon: "office", access: ["inviteUser", "preparePayout", "approvePayout"] },
  { href: "/office/reports", label: "reports", icon: "reports", access: "owner" },
  { href: "/office/money", label: "overview", parent: "money", icon: "cash", access: ["inviteUser", "preparePayout"] },
  { href: "/office/close", label: "dailyClose", parent: "money", icon: "receipt", access: ["matchRemittance"] },
  { href: "/office/settlements", label: "settlements", parent: "money", icon: "payout", access: ["preparePayout", "approvePayout"] },
  { href: "/office/users", label: "users", parent: "settings", icon: "users", access: ["inviteUser"] },
  { href: "/office/shops", label: "shops", parent: "settings", icon: "shop", access: ["saveShop"] },
  { href: "/office/rates", label: "rates", parent: "settings", icon: "rates", access: ["saveArea"] },
  { href: "/office/history", label: "history", parent: "settings", icon: "clock", access: ["inviteUser"] },

  { href: "/driver", label: "driverHome", icon: "home", access: driver },
  { href: "/driver?view=deliveries", label: "stops", icon: "route", access: driver },
  { href: "/driver?view=available", label: "driverOffers", icon: "map", access: driver },
  { href: "/driver?view=parcels", label: "parcels", icon: "parcel", access: driver },
  { href: "/driver/shift", label: "shift", icon: "wallet", access: driver },
  { href: "/shop", label: "shopHome", icon: "home", access: shop },
  { href: "/shop/shipments", label: "shipments", icon: "parcel", access: shop },
  { href: "/shop/customers", label: "shopCustomers", icon: "users", access: shop },
  { href: "/shop/reports", label: "shopReports", icon: "reports", access: shop },
  { href: "/shop/services", label: "services", icon: "shop", access: shop },
  { href: "/shop/settings", label: "shopSettings", parent: "shopHome", icon: "settings", access: ["saveShopSettings"] },
  { href: "/shop/returns", label: "returns", parent: "shipments", icon: "returns", access: shop },
  { href: "/shop/new", label: "newParcel", parent: "shipments", icon: "newParcel", access: shop },
  { href: "/shop/payouts", label: "payouts", icon: "wallet", access: shop },
];

// Pages without a menu entry, and entries whose name does not fit in "Back to".
const others: Record<string, Page> = {
  "/shop/new/*": "importOrders",
  "/shop/shipments/*": "shipment",
  "/shop/shipments/*/edit": "editParcel",
  "/shop/shipments/*/label": "label",
  "/dispatch?view=week": "week",
  "/dispatch/parcels/*": "parcel",
  "/dispatch/manifest/*": "manifest",
  "/dispatch/buyers/*": "buyerProfile",
  "/driver/stops/*": "stop",
  "/driver/stops/*/complete": "complete",
  "/office/money": "money",
  "/office/shops/*": "shopProfile",
  "/messages": "messages",
  "/features": "featureMap",
};

const read = (address: string) => new URL(address, "https://abulogi.example");

/** What to call the page at an address, for a link that leads back to it. */
export function pageAt(address: string): Page | undefined {
  const { pathname, searchParams } = read(address);
  const path = pathname.replace(/^(\/\w+\/\w+)\/[^/]+/, "$1/*");
  const view = path + "?view=" + searchParams.get("view");
  // The menu calls this page Today. On another day that would be wrong.
  if (path === "/dispatch" && searchParams.has("day")) return;
  return others[view] ?? others[path] ?? destinations.findLast(({ href }) => href === path || href === view)?.label;
}

// Filters, searches and open panels stay on one page. The office keeps a few pages under one path.
function page(address: string) {
  const { pathname, searchParams } = read(address);
  return [pathname, ...["view", "place", "new"].filter(key => searchParams.has(key))].join();
}

export const samePage = (a: string, b: string) => page(a) === page(b);

export function landingPath(roles: Role[]) {
  const home = homePathFor(roles);
  if (home === "/") return "/features";
  if (home !== "/office") return home;
  if (roles.includes("owner") || roles.includes("dispatcher")) return "/dispatch";
  if (roles.includes("finance")) return "/office/money";
  if (roles.includes("admin")) return "/office/users";
  return "/office/settlements";
}

/** Match before filtering. A hidden child must not inherit access to its parent. */
export function navigation(path: string, roles: Role[], allowed: (command: Command["type"]) => boolean) {
  const [pathname, query] = path.split("?");
  const params = new URLSearchParams(query);
  const view = params.get("view");
  // Profiles belong to an existing workspace. Reading one shop must not
  // make the Settings list or its edit form available to dispatch.
  const profile = /^\/office\/shops\/[^/]+$/.test(pathname) ? (allowed("saveShop") ? "shops" : "find")
    : /^\/dispatch\/buyers\/[^/]+$/.test(pathname) ? (allowed("assignParcels") ? "find" : "shops") : null;
  const current = pathname.startsWith("/driver/stops/") ? destinations.find(item => item.label === "stops")
    : profile ? destinations.find(item => item.label === profile) : destinations.findLast(({ href }) =>
    pathname === href || pathname.startsWith(href + "/") || (view && href === pathname + "?view=" + view));
  const visible = destinations.filter(({ access }) =>
    access === "owner" ? roles.includes(access) : access.some(allowed),
  );
  const permitted = !!current && visible.includes(current);
  const page = current?.label === "officeHome" ? visible.find(item => item.href === landingPath(roles)) : current;
  const active = permitted ? page?.parent ?? page?.label : undefined;
  const tabs = current?.parent === "money" || current?.parent === "settings"
    ? visible.filter(item => item.parent === current.parent) : [];
  const driverId = pathname === "/dispatch" ? params.get("driver")
    : pathname.startsWith("/dispatch/manifest/") ? pathname.split("/").at(-1) : null;
  return { current, visible, permitted, active, driverId, tabs: permitted && tabs.length > 1 ? tabs : [] };
}

// Use the same waiting work in the sidebar and the office queue. A shop is one
// preparation decision, even if its payout covers several parcels.
function moneyTasks(state: AppState, actor: { kind: "user"; userId: string }) {
  const allowed = (type: Command["type"]) => can(state, actor, type);
  const handovers = remittancesFor(state, actor);
  const payouts = payoutsFor(state, actor);
  return {
    shortages: allowed("resolveShortage") ? handovers.filter(r => r.status === "short").length : 0,
    matchQueue: allowed("matchRemittance") ? handovers.filter(r => r.status === "submitted").length : 0,
    approveQueue: allowed("approvePayout")
      ? payouts.filter(b => b.status === "prepared" && b.preparedBy !== actor.userId).length : 0,
    sendQueue: allowed("confirmPayoutSent") ? payouts.filter(b => b.status === "approved").length : 0,
    prepareQueue: allowed("preparePayout") ? shopsFor(state, actor).filter(shop =>
      payableParcels(state, actor, shop.id).reduce((sum, p) => sum + payoutLineFor(p).netAgorot, 0) > 0).length : 0,
  };
}

export function workspaceFor(state: AppState, user: User, path: string, now: Date) {
  const actor = { kind: "user", userId: user.id } as const;
  const menu = navigation(path, user.roles, command => can(state, actor, command));
  const has = (label: Page) => menu.visible.some(item => item.label === label);
  const counts: Partial<Record<Page, number>> = {};
  const day = dayOf(now);
  const board = has("route") ? dayBoard(state, actor, day, now) : null;
  // The Problems screen includes open requests and merges simultaneous alerts.
  const problems = board && orderedProblems(exceptionsFor(state, actor, now));
  if (problems?.length) counts.exceptions = problems.length;
  if (has("shipments")) {
    const unanswered = parcelsFor(state, actor).filter(p => p.status === "submitted" && p.shopId === user.shopId &&
      boardStatusFor(state, actor, p.id, now)?.state === "no_takers");
    if (unanswered.length) counts.shipments = unanswered.length;
  }
  if (has("stops")) {
    const left = runFor(state, actor, user.id, day, now)?.left;
    if (left) counts.stops = left;
  }
  const tasks = has("dailyClose") || has("settlements") ? moneyTasks(state, actor) : null;
  const waiting = tasks && Object.values(tasks).reduce((sum, count) => sum + count, 0);
  if (waiting) counts.money = waiting;
  // People is the first page in Settings, and new drivers come first there.
  const applicants = usersFor(state, actor).filter(person => person.status === "pending").length;
  if (applicants) counts.settings = applicants;
  const drivers = board?.runs.flatMap(run => run.who.kind === "driver"
    ? [{ user: run.who.user, href: "/dispatch?driver=" + encodeURIComponent(run.who.user.id) }]
    : []) ?? [];
  return { ...menu, counts, drivers, tasks };
}

export type WorkspaceMenu = ReturnType<typeof workspaceFor>;

// Office-only users have no parcel detail page. Show their scoped result in a dialog.
export function parcelHref(parcel: Parcel, user: User, menu: WorkspaceMenu) {
  const id = encodeURIComponent(parcel.id);
  const has = (label: Page) => menu.visible.some(item => item.label === label);
  if (has("find")) return "/dispatch/parcels/" + id;
  if (has("shipments") && parcel.shopId === user.shopId) return "/shop/shipments/" + id;
  if (has("stops") && parcel.assignee?.kind === "driver" && parcel.assignee.userId === user.id) {
    return "/driver/stops/" + id;
  }
  return null;
}
