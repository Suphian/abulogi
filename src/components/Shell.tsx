"use client";

import { LogOut, MessagesSquare, Network, RotateCcw, UsersRound } from "lucide-react";
import { redirect, usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { resetDemo, signOut, useAppState, useCurrentUser } from "@/data";
import { can, homePathFor, type Role, type User } from "@/domain";
import { useLang } from "@/i18n";
import { AppFrame, Button, Dialog, EmptyState, Pill, Row, Text } from "@/ui";
import { ConfirmDialog, LanguageToggle } from "./common";
import { navigation } from "./navigation";
import { PersonSwitcher } from "./PersonSwitcher";
import { screens, words } from "./strings";

function home(user: User) {
  const path = homePathFor(user.roles);
  return path === "/" ? "/features" : path;
}

export function HomeRedirect() {
  const user = useCurrentUser();
  return redirect(user ? home(user) : "/sign-in");
}

function Denied({ user }: { user: User }) {
  const { t } = useLang();
  return (
    <EmptyState
      title={t(words.wrongRole)}
      action={<Button href={home(user)}>{t(words.home)}</Button>}
    />
  );
}

export function NeedsRole({ roles, children }: { roles: readonly Role[]; children: ReactNode }) {
  const user = useCurrentUser();
  if (!user) redirect("/sign-in");
  return roles.some(role => user.roles.includes(role)) ? children : <Denied user={user} />;
}

function PrototypeActions({ user, path }: { user: User | null; path: string }) {
  const { t } = useLang();
  const [dialog, setDialog] = useState<"people" | "reset" | null>(null);
  const close = () => setDialog(null);

  return (
    <>
      {user ? (
        <Button
          variant="quiet"
          aria-label={t(words.switch)}
          icon={<UsersRound />}
          onClick={() => setDialog("people")}
        >
          <span className="hidden md:inline">{t(words.switch)}</span>
        </Button>
      ) : path !== "/sign-in" && (
        <Button variant="quiet" href="/sign-in">{t(words.signIn)}</Button>
      )}
      <Button variant="quiet" href="/features" aria-label={t(screens.featureMap)} icon={<Network />}>
        <span className="hidden md:inline">{t(screens.featureMap)}</span>
      </Button>
      <Button variant="quiet" href="/messages" aria-label={t(screens.messages)} icon={<MessagesSquare />}>
        <span className="hidden md:inline">{t(screens.messages)}</span>
      </Button>
      <LanguageToggle />
      {user && (
        <>
          <Button
            variant="quiet"
            aria-label={t(words.reset)}
            icon={<RotateCcw />}
            onClick={() => setDialog("reset")}
          >
            <span className="hidden md:inline">{t(words.reset)}</span>
          </Button>
          <Dialog
            open={dialog === "people"}
            title={t(words.switch)}
            closeLabel={t(words.close)}
            onClose={close}
            footer={<Button variant="secondary" icon={<LogOut />} onClick={signOut}>{t(words.signOut)}</Button>}
          >
            <PersonSwitcher onSwitch={close} />
          </Dialog>
          <ConfirmDialog
            open={dialog === "reset"}
            title={t(words.resetTitle)}
            confirmLabel={t(words.reset)}
            danger
            onConfirm={resetDemo}
            onClose={close}
          >
            <Text as="p">{t(words.resetDetail)}</Text>
          </ConfirmDialog>
        </>
      )}
    </>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const user = useCurrentUser();
  const state = useAppState();
  const path = usePathname();
  const { t } = useLang();
  const shared = path === "/messages" || path === "/features";
  if (!user && !shared && path !== "/sign-in") redirect("/sign-in");
  if (user && path === "/sign-in") redirect(home(user));

  const menu = user && navigation(path, user.roles, command =>
    can(state, { kind: "user", userId: user.id }, command),
  );
  const nav = menu?.visible.map(item => ({
    href: item.href,
    label: t(screens[item.label]),
    icon: <item.icon />,
    active: menu.current === item,
  }));

  return (
    <AppFrame
      key={user?.id}
      brand={
        <Row gap={3}>
          {path !== "/sign-in" && <span>{t(words.app)}</span>}
          <Pill tone="info">{t(words.prototype)}</Pill>
          {user && <Text tone="muted" size="small">{t(user.name)}</Text>}
        </Row>
      }
      nav={nav ?? []}
      moreLabel={t(words.more)}
      topActions={<PrototypeActions user={user} path={path} />}
      skipLabel={t(words.skip)}
    >
      {user && !shared && !menu?.permitted ? <Denied user={user} /> : children}
    </AppFrame>
  );
}
