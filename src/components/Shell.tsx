"use client";

import { redirect, usePathname, useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { MotionConfig } from "motion/react";
import { createContext, useCallback, useContext, useEffect, useId, useMemo, useState, type ReactNode } from "react";
import { resetDemo, signOut, useActor, useApplicant, useAppState, useCurrentUser, useNow } from "@/data";
import { parcelFor, trackFor, type Message, type Role, type User } from "@/domain";
import { useLang } from "@/i18n";
import { AppFrame, Avatar, Button, Dialog, EmptyState, IconButton, List, Menu, Row, Stack, Text, useToast, Welcome } from "@/ui";
import { useShopNotices } from "@/data/shopNotices";
import { notifyShop } from "@/data/shopAlerts";
import { settings as shopAlertWords } from "@/features/shop/strings";
import { useOfferAlerts, useOfferNotices } from "@/data/offerAlerts";
import { words as offerWords } from "@/features/driver/online/strings";
import { MessageText } from "@/features/messages/MessageText";
import { shipmentPath } from "@/features/shop/shop";
import { PhoneLink } from "./links";
import { useDesktop } from "@/ui/frame";
import { Brand, Masthead, NotificationToggle } from "@/ui/identity";
import { Icon } from "@/ui/icons";
import { WaitingScreen } from "@/features/sign-up/WaitingScreen";
import { Commands } from "./Commands";
import { ConfirmDialog, LanguageToggle } from "./common";
import { frameNav } from "./frameNav";
import { landingPath, workspaceFor, type WorkspaceMenu } from "./navigation";
import { MoneyTimeline, ParcelRow } from "./parcels";
import { ParcelTrack } from "./ParcelTrack";
import { PersonSwitcher } from "./PersonSwitcher";
import { screens, words } from "./strings";
import { useTrail } from "./trail";
import { workspaceLabel } from "./WorkspaceTitle";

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

function useThemeItems() {
  const { theme, setTheme, t } = useLang();
  return (["light", "dark", "system"] as const).map(key => ({
    key, title: t(words[key]), checked: theme === key, onChoose: () => setTheme(key),
  }));
}

function WorkspaceTools({ onSearch, settingsHref }: {
  onSearch: () => void; settingsHref?: string;
}) {
  const router = useRouter();
  const { lang, t } = useLang();
  const dir = lang === "ar" ? "rtl" : "ltr";
  const themes = useThemeItems();
  return <div className="ui-sidebar-tools" dir="ltr">
    <div className="ui-chat-shortcut" dir={dir}>
      <IconButton label={t(screens.messages)} icon={<Icon name="messages" />}
        onClick={() => router.push("/messages?chat=inbox")} />
      <Link href="/messages?chat=support">{t(words.customerSupport)}</Link>
    </div>
    <div dir={dir} title={t(screens.settings)}>
      <Menu label={t(screens.settings)} trigger={<Icon name="settings" size={21} />} items={[
        ...(settingsHref ? [{ key: "shop", title: t(screens.shopSettings), icon: <Icon name="shop" />, onChoose: () => router.push(settingsHref) }] : []),
        ...themes,
      ]} />
    </div>
    <IconButton label={t(words.search)} icon={<Icon name="search" />} onClick={onSearch} />
  </div>;
}

function ProfileTools({ children }: { children: ReactNode }) {
  const { lang, setLang } = useLang();
  const id = useId();
  const next = lang === "en" ? "ar" : "en";
  const dir = lang === "ar" ? "rtl" : "ltr";
  return <div className="ui-brand-tools" dir="ltr">
    <div dir={dir}>{children}</div>
    <button type="button" className="ui-language-slide" data-selected={lang}
      aria-labelledby={id + next} onClick={() => setLang(next)}>
      <span id={id + "en"} lang="en">{words.language.ar}</span>
      <span id={id + "ar"} lang="ar">{words.language.en}</span>
    </button>
  </div>;
}

function AccountMenu({ user, onSwitch, onReset, compact, phone }: {
  user: User; onSwitch: () => void; onReset: () => void; compact?: boolean; phone?: boolean;
}) {
  const { t } = useLang();
  const themes = useThemeItems();
  const router = useRouter();
  return (
    <Menu label={t(user.name)} trigger={compact ? <Avatar name={t(user.name)} size="large" /> :
      <Row gap={2}>
        <Avatar name={t(user.name)} size="small" />
        <span>{t(user.name)}</span>
        <Icon name="more" />
      </Row>
    } items={[
      { key: "switch", title: t(words.switch), icon: <Icon name="switchUser" />, onChoose: onSwitch },
      ...(phone ? [] : [{ key: "messages", title: t(screens.messages), icon: <Icon name="messages" />, onChoose: () => router.push("/messages") }]),
      { key: "features", title: t(screens.featureMap), icon: <Icon name="featureMap" />, onChoose: () => router.push("/features") },
      ...(compact ? [] : themes),
      { key: "reset", title: t(words.reset), icon: <Icon name="reset" />, danger: true, onChoose: onReset },
      { key: "out", title: t(words.signOut), icon: <Icon name="signOut" />, onChoose: signOut },
    ]} />
  );
}

type Overlay = "search" | "people" | "reset" | "support" | { parcelId: string } | null;

function LiveMessage({ message }: { message: Message }) {
  const { lang } = useLang();
  const desktop = useDesktop();
  return <MessageText message={message} language={lang} preview compact={!desktop} />;
}

function NotificationSwitch() {
  const { t } = useLang();
  const toast = useToast();
  const [enabled, setEnabled] = useOfferAlerts();
  return <NotificationToggle label={t(offerWords.notifications)} checked={enabled} onChange={on => {
    setEnabled(on);
    toast(t(on ? offerWords.alertsOn : offerWords.alertsOff));
  }} />;
}

function DriverNotices() {
  const toast = useToast();
  const { t } = useLang();
  useOfferNotices(useCallback((signal: AbortSignal) => {
    toast(t(offerWords.newOffer), "good", { href: "/driver?view=available", signal });
  }, [toast, t]));
  return null;
}

function SignedIn({ user, path, children }: { user: User; path: string; children: ReactNode }) {
  const { lang, t } = useLang();
  const desktop = useDesktop();
  const state = useAppState();
  const actor = useActor();
  const now = useNow();
  const toast = useToast();
  const show = useCallback((message: Message & { parcelId: string }, signal: AbortSignal) => {
    // The in-app notice remains available if the device refuses notifications.
    void notifyShop(user.id, t(shopAlertWords.alertTitle), t(shopAlertWords.pickupUpdate), signal).catch(() => {});
    toast(<LiveMessage message={message} />, message.template === "pickup_accepted" ? "good" : "warn",
      { href: shipmentPath(message.parcelId), signal });
  }, [toast, user.id, t]);
  useShopNotices(user.id, show);
  const params = useSearchParams();
  const destination = path === "/dispatch" || path === "/driver" ? path + "?" + params : path;
  const menu = useMemo(() => workspaceFor(state, user, destination, now), [state, user, destination, now]);
  const nav = frameNav(menu, lang);
  const merchant = path === "/shop" || path.startsWith("/shop/");
  const driver = menu.permitted && (path === "/driver" || path.startsWith("/driver/"));
  const home = driver ? "/driver" : landingPath(user.roles);
  const showTools = (merchant && menu.permitted) || driver;
  const headerPage = driver && (path === "/driver" || path === "/driver/shift")
    ? menu.active
    : merchant && menu.permitted && menu.current?.href === path
      ? (path === "/shop/returns" ? "shipments" : menu.current.label)
      : undefined;
  const profile = workspaceLabel(path, user)?.[lang];
  const brand = <Brand label={t(words.app)} href={home} profile={profile}
    action={driver && <NotificationSwitch />} />;
  const shared = path === "/messages" || path === "/features";
  const back = useTrail(user.id);
  const [overlay, setOverlay] = useState<Overlay>(null);
  const close = () => setOverlay(null);
  const switchPerson = () => setOverlay("people");
  const account = <AccountMenu user={user} compact={desktop && showTools} phone={!desktop}
    onSwitch={switchPerson} onReset={() => setOverlay("reset")} />;
  const shopSettings = !driver ? menu.visible.find(page => page.label === "shopSettings") : undefined;
  const tools = desktop && showTools && <ProfileTools>{account}</ProfileTools>;
  const shop = menu.visible.some(page => page.label === "shipments");
  const phoneFooter = <>
    <div className="ui-nav-section">
      <Link className="ui-nav-link" href={shop || driver ? "/messages?chat=inbox" : "/messages"} aria-current={path === "/messages" ? "page" : undefined}>
        <Icon name="messages" />{t(screens.messages)}
      </Link>
      {shopSettings && (
        <Link className="ui-nav-link" href={shopSettings.href} aria-current={menu.current === shopSettings ? "page" : undefined}>
          <Icon name="settings" />{t(screens.shopSettings)}
        </Link>
      )}
      {(shop || driver) && (
        <button type="button" className="ui-nav-link" aria-haspopup="dialog" onClick={() => setOverlay("support")}>
          <Icon name="call" />{t(words.customerSupport)}
        </button>
      )}
    </div>
    <Row className="justify-between pt-3" gap={1}>{account}<LanguageToggle /></Row>
  </>;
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
      {user.roles.includes("driver") && <DriverNotices key={user.id} />}
      <AppFrame
        fullWidthBrand={merchant || driver}
        headerTitle={headerPage ? t(screens[headerPage]) : undefined}
        key={path}
        {...nav}
        brand={<>{brand}{tools}</>}
        banner={brand}
        moreLabel={t(words.menu)}
        closeLabel={t(words.close)}
        skipLabel={t(words.skip)}
        search={tools ? undefined : { label: t(words.search), onOpen: () => setOverlay("search") }}
        back={back}
        footer={!desktop ? phoneFooter : tools ? (<>
          <div className="ui-route-divider" aria-hidden="true" />
          <button type="button" className="ui-support-card" aria-haspopup="dialog" onClick={() => setOverlay("support")}>
            <Image src="/abu-logi-support.webp" width={80} height={80} alt="" />
            <span>
              <span lang="en">{words.supportLabel.en}</span>
              <span lang="ar">{words.supportLabel.ar}</span>
            </span>
            <Icon name="forward" size={20} />
          </button>
          <WorkspaceTools settingsHref={shopSettings?.href} onSearch={() => setOverlay("search")} />
        </>) :
          <Row gap={1} className="justify-between">
            {account}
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
      <Dialog open={overlay === "support"} title={t(words.customerSupport)} closeLabel={t(words.close)} onClose={close}
        illustration={<Image src="/abu-logi-support.webp" width={880} height={880} sizes="(min-width: 720px) 440px, 94vw" alt="" />}>
        <Stack gap={2}>
          <Text>{t(words.demoContacts)}</Text>
          <div className="grid gap-2">
            <PhoneLink phone={state.settings.supportPhone} />
            <div className="grid grid-cols-2 gap-2">
              <Button variant="secondary" href={`sms:${state.settings.supportPhone.replace(/[^+0-9]/g, "")}`} icon={<Icon name="message" />}>{t(words.textSupport)}</Button>
              <Button variant="secondary" href="mailto:support@abulogi.example" icon={<Icon name="mail" />}>{t(words.emailSupport)}</Button>
            </div>
            <Button href="/messages?chat=support" onClick={close} icon={<Icon name="messages" />}>{t(words.chatSupport)}</Button>
          </div>
          {driver ? <Button variant="quiet" href="/driver?view=parcels" onClick={close}>{t(screens.parcels)}</Button> : <>
            <Text>{t(words.parcelHelp)}</Text>
            <Button variant="quiet" href="/shop/shipments" onClick={close}>{t(words.chooseShipment)}</Button>
          </>}
        </Stack>
      </Dialog>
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
  const applicant = useApplicant();
  const path = usePathname();
  const { t } = useLang();
  const entry = path === "/sign-in" || path === "/sign-up";
  if (user) {
    if (entry) redirect(landingPath(user.roles));
    return <SignedIn key={user.id} user={user} path={path}>{children}</SignedIn>;
  }
  // Before the paths are checked, so no address shows an unapproved driver anything else.
  if (applicant) return (
    <Welcome>
      <main className="flex flex-col gap-4 pb-4">
        <Masthead label={t(words.app)} slogan={t(words.slogan)} badge={t(words.prototype)} action={<LanguageToggle />} compact />
        <div className="px-4"><WaitingScreen person={applicant} /></div>
      </main>
    </Welcome>
  );
  if (!entry && path !== "/messages" && path !== "/features") redirect("/sign-in");
  const page = (
    <main className="flex flex-col gap-4 pb-4">
      <Masthead label={t(words.app)} href={path === "/sign-in" ? undefined : "/sign-in"}
        slogan={t(words.slogan)} badge={t(words.prototype)}
        action={<LanguageToggle />} compact={path !== "/sign-in"} />
      <div className={entry ? "px-4" : "mx-auto w-full max-w-3xl px-4"}>
        {children}
      </div>
      {path !== "/sign-up" && <Row className="justify-center">
        {!entry && <Button variant="quiet" href="/sign-in">{t(words.signIn)}</Button>}
        {path !== "/features" && <Button variant="quiet" href="/features">{t(screens.featureMap)}</Button>}
        {path !== "/messages" && <Button variant="quiet" href="/messages">{t(screens.messages)}</Button>}
      </Row>}
    </main>
  );
  return entry ? <Welcome>{page}</Welcome> : page;
}
