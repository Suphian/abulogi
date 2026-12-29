import type { Lang } from "@/domain";
import type { NavItem, NavSection } from "@/ui";
import { Icon } from "@/ui/icons";
import type { WorkspaceMenu } from "./navigation";
import { onlineWord } from "./online";
import { driverAvatar } from "./parcelLine";
import { screens, words } from "./strings";

type Page = keyof typeof screens;

export function frameNav(menu: WorkspaceMenu, lang: Lang) {
  const sections: NavSection[] = [];
  const byLabel = new Map<Page, NavItem>();
  const driver = menu.drivers.find(d => d.user.id === menu.driverId);

  function section(key: "dispatch" | "office" | "driver" | "shop", labels: Page[]) {
    const items: NavItem[] = [];
    for (const label of labels) {
      // A group opens its first permitted tab, e.g. Payouts for an approver.
      const tab = label === "money" || label === "settings";
      const page = menu.visible.find(item => tab ? item.parent === label : item.label === label);
      if (!page) continue;
      const icon = label === "money" ? "cash" : label === "settings" ? "settings" : page.icon;
      const item = {
        href: page.href, label: screens[label][lang], icon: <Icon name={icon} play={false} />,
        active: menu.active === label && !driver, count: menu.counts[label],
      };
      items.push(item);
      byLabel.set(label, item);
    }
    if (!items.length) return;
    const title = key === "office" ? screens.officeHome : words[key];
    sections.push({ key, title: sections.length ? title[lang] : undefined, items });
  }

  section("dispatch", ["route", "find", "exceptions"]);
  if (menu.drivers.length) sections.push({
    key: "drivers", title: words.drivers[lang],
    items: menu.drivers.map(({ user, href }) => ({
      href, label: user.name[lang], active: driver?.user.id === user.id, icon: driverAvatar(user, lang),
      count: onlineWord(user)[lang],
    })),
  });
  section("office", ["reports", "money", "settings"]);
  const driverTabs: Page[] = ["driverHome", "driverOffers", "stops", "parcels", "shift"];
  section("driver", driverTabs);
  section("shop", ["shopHome", "shipments", "services", "shopCustomers", "shopReports", "payouts"]);

  // New parcel belongs to Shipments on desktop and has its own phone tab.
  const shipments = byLabel.get("shipments");
  const create = menu.visible.find(page => page.label === "newParcel");
  if (shipments && create) {
    const active = menu.current === create;
    byLabel.set("shipments", { ...shipments, active: shipments.active && !active });
    byLabel.set("newParcel", {
      href: create.href, label: screens.newParcel[lang], active, icon: <Icon name={create.icon} play={false} />,
    });
  }

  // The desktop map is part of Today. On phones it has its own tab.
  const today = byLabel.get("route");
  if (today) {
    const map = menu.current?.label === "map" && !driver;
    byLabel.set("route", { ...today, active: today.active && !map });
    byLabel.set("map", {
      href: "/dispatch?view=map", label: screens.map[lang], active: map, icon: <Icon name="map" play={false} />,
    });
  }
  const shopTabs: Page[] = ["shopHome", "shipments", "newParcel"];
  const priority: Page[] = shipments && menu.current?.href.startsWith("/shop") ? shopTabs
    : today ? ["route", "map", "exceptions", byLabel.has("money") ? "money" : "find"]
    : byLabel.has("stops") ? driverTabs
    : shipments ? shopTabs
    : ["reports", "money", "settings"];
  const tabs = priority.flatMap(key => byLabel.get(key) ?? []);
  return { sections, tabs };
}
