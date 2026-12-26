"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useActor, useAppState } from "@/data";
import { isEditable, type User } from "@/domain";
import { searchLocalizedParcels, useLang } from "@/i18n";
import { CommandMenu, type CommandItem } from "@/ui";
import { Icon, type IconName } from "@/ui/icons";
import { parcelHref, type WorkspaceMenu } from "./navigation";
import { driverAvatar, ParcelStateIcon } from "./parcelLine";
import { previousNames, screens, words } from "./strings";

type Props = {
  menu: WorkspaceMenu;
  user: User;
  onClose: () => void;
  onSwitch: () => void;
  onParcel: (id: string) => void;
};

export function Commands({ menu, user, onClose, onSwitch, onParcel }: Props) {
  const { lang, t, say } = useLang();
  const state = useAppState();
  const actor = useActor();
  const router = useRouter();
  const [query, setQuery] = useState("");
  function jump(href: string) {
    return () => {
      onClose();
      router.push(href);
    };
  }
  function page(href: string, label: keyof typeof screens, icon: IconName, parent?: keyof typeof screens): CommandItem {
    const text = screens[label];
    const previous = previousNames[label];
    const group = parent === "money" || parent === "settings" ? screens[parent] : undefined;
    return {
      key: href, title: t(text), note: group && t(group),
      find: [text.en, text.ar, previous?.en, previous?.ar, group?.en, group?.ar, href].join(" "),
      icon: <Icon name={icon} />, onChoose: jump(href),
    };
  }
  const search = query.trim();
  const pages = menu.visible
    .filter(item => item.label !== "shopHome" || search)
    .map(item => page(item.href, item.label, item.icon, item.parent));
  for (const { user, href } of menu.drivers) {
    const name = t(user.name);
    pages.push({ key: href, title: name, find: [user.name.en, user.name.ar].join(" "),
      icon: driverAvatar(user, lang), onChoose: jump(href) });
    pages.push({ ...page("/dispatch/manifest/" + encodeURIComponent(user.id), "manifest", "document"), note: name });
  }
  pages.push(page("/messages", "messages", "messages"), page("/features", "featureMap", "featureMap"));
  const matches = search ? searchLocalizedParcels(state, actor, search) : [];
  // Try a formatted phone only after an exact invoice or ID lookup.
  if (!matches.length && /^\+?[\d٠-٩۰-۹ ()-]+$/.test(search)) {
    const phone = search.replace(/[٠-٩۰-۹]/g, d => String(d.charCodeAt(0) % 16))
      .replace(/[() -]/g, "").replace(/^0097/, "+97");
    if (phone && phone !== search) matches.push(...searchLocalizedParcels(state, actor, phone));
  }
  const parcels = matches.flatMap<CommandItem>(parcel => {
    const href = parcelHref(parcel, user, menu);
    const ref = "\u2066" + parcel.id + "\u2069";
    const result: CommandItem = {
      key: parcel.id, title: ref, note: [say(parcel.buyer.name), say(parcel.contents)].filter(Boolean).join(" · "),
      // Keep matches from the domain even when the menu filters formatted numbers again.
      find: query, icon: <ParcelStateIcon parcel={parcel} />,
      onChoose: href ? jump(href) : () => onParcel(parcel.id),
    };
    if (href?.startsWith("/shop/")) {
      const links = [page(href + "/label", "label", "print")];
      if (isEditable(parcel)) links.push(page(href + "/edit", "editParcel", "document"));
      return [result, ...links.map(link => ({ ...link, note: ref, find: query }))];
    }
    if (href?.startsWith("/driver/") && parcel.status === "out_for_delivery") {
      return [result, { ...page(href + "/complete", "complete", "parcelDelivered"), note: ref, find: query }];
    }
    return [result];
  });

  return (
    <CommandMenu open onClose={onClose} label={t(words.search)} placeholder={t(words.searchHint)}
      empty={t(words.noResults)} query={query} onQuery={setQuery}
      groups={[
        { key: "parcels", title: t(screens.parcels), items: parcels },
        { key: "pages", title: t(words.pages), items: pages },
        { key: "person", title: t(words.prototype), items: [{
          key: "switch", title: t(words.switch), icon: <Icon name="switchUser" />, onChoose: onSwitch,
        }] },
      ]}
    />
  );
}
