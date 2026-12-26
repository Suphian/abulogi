"use client";

import { redirect, usePathname, useRouter, useSearchParams } from "next/navigation";
import { MotionConfig } from "motion/react";
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { resetDemo, signOut, useActor, useAppState, useCurrentUser, useNow } from "@/data";
import { parcelFor, trackFor, type Role, type User } from "@/domain";
import { useLang } from "@/i18n";
import { AppFrame, Avatar, Button, Dialog, EmptyState, List, Menu, Row, Stack, Text, Welcome } from "@/ui";
import { Brand, Masthead, PhoneBrand } from "@/ui/identity";
import { Icon } from "@/ui/icons";
import { Commands } from "./Commands";
import { ConfirmDialog, LanguageToggle } from "./common";
import { frameNav } from "./frameNav";
import { landingPath, workspaceFor, type WorkspaceMenu } from "./navigation";
import { MoneyTimeline, ParcelRow } from "./parcels";
import { ParcelTrack } from "./ParcelTrack";
import { PersonSwitcher } from "./PersonSwitcher";
import { screens, words } from "./strings";

const MenuContext = createContext<WorkspaceMenu | null>(null);

export function useWorkspaceMenu() {
  const menu = useContext(MenuContext);
  if (!menu) throw new Error("Expected a signed-in workspace");
  return menu;
}

export function HomeRedirect() {
  const user = useCurrentUser();
  return redirect(user ? landingPath(user.roles) : "/sign-in");
}

function Denied({ user }: { user: User }) {
  const { t } = useLang();
  return (
    <EmptyState
      title={t(words.wrongRole)}
      action={<Button href={landingPath(user.roles)}>{t(words.home)}</Button>}
    />
  );
}

export function NeedsRole({ roles, children }: { roles: readonly Role[]; children: ReactNode }) {
  const user = useCurrentUser();
  if (!user) redirect("/sign-in");
  return roles.some(role => user.roles.includes(role)) ? children : <Denied user={user} />;
}

function AccountMenu({ user, onSwitch, onReset }: {
  user: User; onSwitch: () => void; onReset: () => void;
}) {
  const { theme, setTheme, t } = useLang();
  const router = useRouter();
  return (
    <Menu label={t(user.name)} trigger={
      <Row gap={2}>
        <Avatar name={t(user.name)} size="small" />
        <span>{t(user.name)}</span>
        <Icon name="more" />
      </Row>
    } items={[
      { key: "switch", title: t(words.switch), icon: <Icon name="switchUser" />, onChoose: onSwitch },
      { key: "messages", title: t(screens.messages), icon: <Icon name="messages" />, onChoose: () => router.push("/messages") },
      { key: "features", title: t(screens.featureMap), icon: <Icon name="featureMap" />, onChoose: () => router.push("/features") },
      ...(["light", "dark", "system"] as const).map(key => ({
        key, title: t(words[key]), checked: theme === key, onChoose: () => setTheme(key),
      })),
      { key: "reset", title: t(words.reset), icon: <Icon name="reset" />, danger: true, onChoose: onReset },
      { key: "out", title: t(words.signOut), icon: <Icon name="signOut" />, onChoose: signOut },
    ]} />
  );
}

type Overlay = "search" | "people" | "reset" | { parcelId: string } | null;

function SignedIn({ user, path, children }: { user: User; path: string; children: ReactNode }) {
  const { lang, t } = useLang();
  const state = useAppState();
  const actor = useActor();
  const now = useNow();
  const params = useSearchParams();
  const destination = path === "/dispatch" || path === "/driver" ? path + "?" + params : path;
  const menu = useMemo(() => workspaceFor(state, user, destination, now), [state, user, destination, now]);
  const nav = frameNav(menu, lang);
  const shared = path === "/messages" || path === "/features";
  const [overlay, setOverlay] = useState<Overlay>(null);
  const close = () => setOverlay(null);
  const switchPerson = () => setOverlay("people");
  const parcel = overlay && typeof overlay === "object" ? parcelFor(state, actor, overlay.parcelId) : null;

  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k" && !event.isComposing) {
        event.preventDefault();
        setOverlay("search");
      }
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);

  return (
    // Icon also reacts to hover and presses. Keep chrome still without masking
    // one-off feedback supplied by the screen itself.
    <MotionConfig isStatic>
      <AppFrame
        key={path}
        {...nav}
        brand={<Brand label={t(words.app)} />}
        banner={<PhoneBrand label={t(words.app)} action={<LanguageToggle />} />}
        moreLabel={t(words.more)}
        closeLabel={t(words.close)}
        skipLabel={t(words.skip)}
        search={{ label: t(words.search), onOpen: () => setOverlay("search") }}
        footer={
          <Row gap={1} className="justify-between">
            <AccountMenu user={user} onSwitch={switchPerson} onReset={() => setOverlay("reset")} />
            <div className="hidden lg:block"><LanguageToggle /></div>
          </Row>
        }
      >
        <MotionConfig isStatic={false}>
          <MenuContext value={menu}>
            {shared || menu.permitted ? children : <Denied user={user} />}
          </MenuContext>
        </MotionConfig>
      </AppFrame>
      {overlay === "search" && (
        <Commands menu={menu} user={user} onClose={close} onSwitch={switchPerson}
          onParcel={parcelId => setOverlay({ parcelId })} />
      )}
      <Dialog open={overlay === "people"} title={t(words.switch)} closeLabel={t(words.close)} onClose={close}>
        <PersonSwitcher onSwitch={close} />
      </Dialog>
      <ConfirmDialog open={overlay === "reset"} title={t(words.resetTitle)} confirmLabel={t(words.reset)}
        danger onConfirm={resetDemo} onClose={close}>
        <Text as="p">{t(words.resetDetail)}</Text>
      </ConfirmDialog>
      {parcel && (
        <Dialog open title={t(screens.parcel)} closeLabel={t(words.close)} onClose={close}>
          <Stack>
            <List><ParcelRow parcel={parcel} /></List>
            <ParcelTrack events={trackFor(state, actor, parcel.id)} parcelStatus={parcel.status} />
            <MoneyTimeline parcel={parcel} />
          </Stack>
        </Dialog>
      )}
    </MotionConfig>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const user = useCurrentUser();
  const path = usePathname();
  const { t } = useLang();
  if (user) {
    if (path === "/sign-in") redirect(landingPath(user.roles));
    return <SignedIn key={user.id} user={user} path={path}>{children}</SignedIn>;
  }
  if (path !== "/sign-in" && path !== "/messages" && path !== "/features") redirect("/sign-in");
  const page = (
    <main className="flex flex-col gap-4 pb-4">
      <Masthead label={t(words.app)} slogan={t(words.slogan)} badge={t(words.prototype)}
        action={<LanguageToggle />} compact={path !== "/sign-in"} />
      <div className={path === "/sign-in" ? "px-4" : "mx-auto w-full max-w-3xl px-4"}>
        {children}
      </div>
      <Row className="justify-center">
        {path !== "/sign-in" && <Button variant="quiet" href="/sign-in">{t(words.signIn)}</Button>}
        {path !== "/features" && <Button variant="quiet" href="/features">{t(screens.featureMap)}</Button>}
        {path !== "/messages" && <Button variant="quiet" href="/messages">{t(screens.messages)}</Button>}
      </Row>
    </main>
  );
  return path === "/sign-in" ? <Welcome>{page}</Welcome> : page;
}
