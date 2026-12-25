import {
  can, dayBoard, dayOf, parcelsFor, payoutsFor, remittancesFor, runFor, shopsFor, usersFor,
  type Actor, type AppState, type Command, type Parcel, type Role, type User,
} from "@/domain";
import type { IconName } from "@/ui/icons";
import type { screens } from "./strings";

type Section = "dispatch" | "tools" | "office" | "admin" | "driver" | "shop";
type Destination = {
  href: string;
  label: keyof typeof screens;
  icon: IconName;
  section: Section;
  // Office home remains a landing page and a command destination.
  access: readonly Command["type"][] | "owner";
};

const shop = ["createParcel"] as const;
const dispatch = ["assignParcels"] as const;
const driver = ["endShift"] as const;

export const destinations: Destination[] = [
  { href: "/dispatch", label: "route", icon: "calendar", section: "dispatch", access: dispatch },
  { href: "/dispatch/pickups", label: "pickups", icon: "parcel", section: "dispatch", access: dispatch },
  { href: "/dispatch?view=hub", label: "hub", icon: "hub", section: "dispatch", access: dispatch },
  { href: "/dispatch/exceptions", label: "exceptions", icon: "exceptions", section: "dispatch", access: dispatch },
  { href: "/dispatch/parcels", label: "find", icon: "parcelSearch", section: "tools", access: dispatch },
  { href: "/dispatch/import", label: "importReport", icon: "importReport", section: "tools", access: ["importCarrierReport"] },

  { href: "/office", label: "officeHome", icon: "office", section: "office", access: ["inviteUser", "preparePayout", "approvePayout"] },
  { href: "/office/money", label: "money", icon: "cash", section: "office", access: ["inviteUser", "preparePayout"] },
  { href: "/office/close", label: "dailyClose", icon: "receipt", section: "office", access: ["matchRemittance"] },
  { href: "/office/settlements", label: "settlements", icon: "payout", section: "office", access: ["preparePayout", "approvePayout"] },
  { href: "/office/reports", label: "reports", icon: "reports", section: "office", access: "owner" },
  { href: "/office/users", label: "users", icon: "users", section: "admin", access: ["inviteUser"] },
  { href: "/office/shops", label: "shops", icon: "shop", section: "admin", access: ["saveShop"] },
  { href: "/office/rates", label: "rates", icon: "rates", section: "admin", access: ["saveArea"] },

  { href: "/driver", label: "stops", icon: "route", section: "driver", access: driver },
  { href: "/driver?view=parcels", label: "parcels", icon: "parcel", section: "driver", access: driver },
  { href: "/driver/shift", label: "shift", icon: "wallet", section: "driver", access: driver },
  { href: "/shop", label: "shopHome", icon: "shop", section: "shop", access: shop },
  { href: "/shop/new", label: "newParcel", icon: "newParcel", section: "shop", access: shop },
  { href: "/shop/shipments", label: "shipments", icon: "parcel", section: "shop", access: shop },
  { href: "/shop/returns", label: "returns", icon: "returns", section: "shop", access: shop },
  { href: "/shop/payouts", label: "payouts", icon: "wallet", section: "shop", access: shop },
];

/** Match before filtering. A hidden child must not inherit access to its parent. */
export function navigation(path: string, roles: Role[], allowed: (command: Command["type"]) => boolean) {
  const current = destinations.findLast(({ href }) => path === href || path.startsWith(href + "/"));
  const visible = destinations.filter(({ access }) =>
    access === "owner" ? roles.includes(access) : access.some(allowed),
  );
  return { current, visible, permitted: !!current && visible.includes(current) };
}

export function workspaceFor(state: AppState, user: User, path: string, now: Date) {
  const actor: Actor = { kind: "user", userId: user.id };
  const menu = navigation(path, user.roles, command => can(state, actor, command));
  const has = (label: Destination["label"]) => menu.visible.some(item => item.label === label);
  const counts: Partial<Record<Destination["label"], number>> = {};
  const day = dayOf(now);
  const board = has("route") ? dayBoard(state, actor, day, now) : null;
  if (board) {
    counts.pickups = board.toPickUp.length;
    counts.hub = board.atHub.length;
    counts.exceptions = board.problems.length;
    counts.route = board.toCheck.length + counts.pickups + board.collected.length + counts.hub
      + board.onTheWay.length + counts.exceptions + board.delivered.length;
  }
  if (has("stops")) counts.stops = runFor(state, actor, user.id, day, now)?.left;
  if (has("shipments")) {
    const mine = parcelsFor(state, actor).filter(p => p.shopId === user.shopId);
    counts.shipments = mine.length;
    counts.returns = mine.filter(p => p.status === "returning" || p.status === "returned").length;
  }
  if (has("dailyClose")) counts.dailyClose = remittancesFor(state, actor).filter(r => r.status !== "matched").length;
  if (has("settlements")) {
    counts.settlements = payoutsFor(state, actor).filter(p => p.status === "prepared" || p.status === "approved").length;
  }
  if (has("users")) counts.users = usersFor(state, actor).length;
  if (has("shops")) counts.shops = shopsFor(state, actor).length;
  const drivers = board?.runs.flatMap(run => run.who.kind === "driver"
    ? [{ user: run.who.user, left: run.left, href: "/dispatch?driver=" + encodeURIComponent(run.who.user.id) }]
    : []) ?? [];
  return { ...menu, counts, drivers };
}

export type WorkspaceMenu = ReturnType<typeof workspaceFor>;

// Office-only users have no parcel detail page. Show their scoped result in a dialog.
export function parcelHref(parcel: Parcel, user: User, menu: WorkspaceMenu) {
  const id = encodeURIComponent(parcel.id);
  const has = (label: Destination["label"]) => menu.visible.some(item => item.label === label);
  if (has("find")) return "/dispatch/parcels/" + id;
  if (has("shipments") && parcel.shopId === user.shopId) return "/shop/shipments/" + id;
  if (has("stops") && parcel.assignee?.kind === "driver" && parcel.assignee.userId === user.id) {
    return "/driver/stops/" + id;
  }
  return null;
}
