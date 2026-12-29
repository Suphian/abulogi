"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { useCurrentUser } from "@/data";
import { homePathFor, type User } from "@/domain";
import { demoText } from "@/domain/demoText";
import { useLang } from "@/i18n";
import { words } from "./strings";

export function workspaceLabel(path: string, user: User | null) {
  // A tracking link can be opened in a signed-in merchant or driver tab.
  if (!user || path.startsWith("/b/") || path === "/sign-in") return;
  const { roles } = user;
  if (roles.includes("merchant") && /^\/shop(?:\/|$)/.test(path)) return words.merchantPlatform;
  if (roles.includes("driver") && /^\/driver(?:\/|$)/.test(path)) return words.driverPlatform;
  const home = homePathFor(roles);
  if (home === "/shop") return words.merchantPlatform;
  if (home === "/driver") return words.driverPlatform;
}

export function WorkspaceTitle() {
  const { t } = useLang();
  const label = workspaceLabel(usePathname(), useCurrentUser());
  const title = label ? t(demoText.company) + " " + t(label) : t(demoText.company);

  useEffect(() => {
    // Next.js can restore the server title after hydration or navigation.
    function syncTitle() {
      if (document.title !== title) document.title = title;
    }
    syncTitle();
    const observer = new MutationObserver(syncTitle);
    observer.observe(document.head, { childList: true, subtree: true, characterData: true });
    return () => observer.disconnect();
  }, [title]);

  return null;
}
