import type { Lang } from "@/domain";
import { translate } from "@/i18n";
import type { NavItem, NavSection } from "@/ui";
import { Icon } from "@/ui/icons";
import type { WorkspaceMenu } from "./navigation";
import { driverAvatar } from "./parcelLine";
import { screens, words } from "./strings";

export function frameNav(menu: WorkspaceMenu, lang: Lang, selectedDriver: string | null, map: boolean) {
  const sections: NavSection[] = [];
  const byLabel = new Map<string, NavItem>();
  const pages = menu.visible.map(destination => {
    const { href, icon, label } = destination;
    const item = {
      href, icon: <Icon name={icon} play={false} />, label: screens[label][lang],
      active: menu.current === destination && !(label === "route" && (selectedDriver || map)),
      count: menu.counts[label],
    };
    byLabel.set(label, item);
    return item;
  });

  for (const key of ["dispatch", "drivers", "tools", "office", "admin", "driver", "shop"] as const) {
    if (key === "drivers") {
      if (menu.drivers.length) sections.push({
        key, title: words.drivers[lang],
        items: menu.drivers.map(({ user, href, left }) => ({
          href, label: user.name[lang], active: selectedDriver === user.id,
          count: translate(words.left, lang, { count: left }),
          icon: driverAvatar(user, lang),
        })),
      });
      continue;
    }
    const items = pages.filter((_, i) => menu.visible[i].section === key && menu.visible[i].label !== "officeHome");
    if (!items.length) continue;
    const title = sections.length && key !== "tools"
      ? (key === "office" ? screens.officeHome : words[key])[lang] : undefined;
    sections.push({ key, title, items });
  }
  // Leave a slot for More, including the account menu even with few destinations.
  if (byLabel.has("route")) byLabel.set("map", {
    label: screens.map[lang], href: "/dispatch?view=map", active: map, icon: <Icon name="route" play={false} />,
  });
  const priority = byLabel.has("route") ? ["route", "map", "exceptions", "money", "pickups"]
    : byLabel.has("stops") ? ["stops", "parcels", "shift"]
    : byLabel.has("shopHome") ? ["shipments", "newParcel", "returns", "payouts"]
    : ["money", "dailyClose", "settlements", "reports", "users", "shops", "rates"];
  const tabs = priority.flatMap(key => byLabel.get(key) ?? []).slice(0, 4);
  return { sections, tabs };
}
