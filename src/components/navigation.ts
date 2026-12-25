import {
  Banknote, Building2, ChartColumn, ClipboardList, FileUp, HandCoins, MapPinned,
  Package, PackagePlus, RotateCcw, Route, Store, Tags, Truck, Users,
  Wallet, type LucideIcon,
} from "lucide-react";
import type { Command, Role } from "@/domain";
import { screens } from "./strings";

type Destination = {
  href: string;
  label: keyof typeof screens;
  icon: LucideIcon;
  // Any of these grants opens the page. Read-only reports have no command.
  access: readonly Command["type"][] | "owner";
};

const shop = ["createParcel"] as const;
const dispatch = ["assignParcels"] as const;
const driver = ["endShift"] as const;

export const destinations: Destination[] = [
  { href: "/office", label: "officeHome", icon: Building2, access: ["inviteUser", "preparePayout", "approvePayout"] },
  { href: "/office/users", label: "users", icon: Users, access: ["inviteUser"] },
  { href: "/office/shops", label: "shops", icon: Store, access: ["saveShop"] },
  { href: "/office/rates", label: "rates", icon: Tags, access: ["saveArea"] },
  { href: "/office/close", label: "dailyClose", icon: Banknote, access: ["matchRemittance"] },
  { href: "/office/settlements", label: "settlements", icon: HandCoins, access: ["preparePayout", "approvePayout"] },
  { href: "/office/reports", label: "reports", icon: ChartColumn, access: "owner" },

  { href: "/dispatch", label: "route", icon: Route, access: dispatch },
  { href: "/dispatch/pickups", label: "pickups", icon: Truck, access: dispatch },
  { href: "/dispatch/parcels", label: "parcels", icon: Package, access: dispatch },
  { href: "/dispatch/exceptions", label: "exceptions", icon: ClipboardList, access: dispatch },
  { href: "/dispatch/import", label: "importReport", icon: FileUp, access: ["importCarrierReport"] },

  { href: "/driver", label: "stops", icon: MapPinned, access: driver },
  { href: "/driver/shift", label: "shift", icon: Wallet, access: driver },

  { href: "/shop", label: "shopHome", icon: Store, access: shop },
  { href: "/shop/new", label: "newParcel", icon: PackagePlus, access: shop },
  { href: "/shop/shipments", label: "shipments", icon: Package, access: shop },
  { href: "/shop/returns", label: "returns", icon: RotateCcw, access: shop },
  { href: "/shop/payouts", label: "payouts", icon: Wallet, access: shop },
];

/** Find the deepest destination before filtering. A hidden child must not inherit access to its parent. */
export function navigation(
  path: string, roles: Role[], allowed: (command: Command["type"]) => boolean,
) {
  const current = destinations.findLast(({ href }) => path === href || path.startsWith(href + "/"));
  const visible = destinations.filter(({ access }) =>
    access === "owner" ? roles.includes(access) : access.some(allowed),
  );
  return { current, visible, permitted: !!current && visible.includes(current) };
}
