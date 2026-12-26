"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { signIn, useAppState, useCurrentUser } from "@/data";
import type { User } from "@/domain";
import { errorText, role, useLang } from "@/i18n";
import { Avatar, Button, List, ListRow, Row, Section, Stack, Text, useToast } from "@/ui";
import { Icon } from "@/ui/icons";
import { landingPath } from "./navigation";
import { screens, words } from "./strings";

// Only the pre-made demo accounts have a shortcut. New invitations go through verification.
const demoIds = [
  "u-owner", "u-dispatch", "u-driver-1", "u-driver-2", "u-finance", "u-approver", "u-admin",
  "u-shop-shoes", "u-shop-phones", "u-shop-home",
];

function introduction(user: User) {
  if (user.id === "u-owner" && user.roles.includes("owner")) return { work: words.ownerWork, hue: 1 } as const;
  if (user.id === "u-dispatch" && user.roles.includes("dispatcher")) return { work: words.dispatchWork, hue: 3 } as const;
}

export function PersonSwitcher({ onSwitch }: { onSwitch?: () => void }) {
  const { t } = useLang();
  const { users } = useAppState();
  const current = useCurrentUser();
  const toast = useToast();
  const router = useRouter();
  const [expanded, setExpanded] = useState(false);
  const people = demoIds.map(id => users.find(person => person.id === id && person.status === "active"))
    .filter(user => user !== undefined);

  function choose(userId: string) {
    if (current?.id === userId) return onSwitch?.();
    const result = signIn(userId);
    if (!result.ok) return toast(t(errorText[result.error.code]), "bad");
    onSwitch?.();
    // On the sign-in page, Shell redirects for both codes and shortcuts.
    if (current) router.replace(landingPath(result.value.roles));
  }

  function personRow(user: User, index: number) {
    const intro = !current && introduction(user);
    return (
      <ListRow
        key={user.id}
        className={intro ? "py-3" : undefined}
        leading={!current ? (
          <span aria-hidden="true"><Avatar name={t(user.name)} size="large" hue={intro ? intro.hue : ([2, 4, 5, 6] as const)[index % 4]} /></span>
        ) : undefined}
        title={
          <Row gap={2} className={intro ? undefined : "justify-between"}>
            <span>{t(user.name)}</span>
            <Text tone="muted" size="small">
              {user.roles.map(r => t(role[r])).join(t(words.listSeparator))}
            </Text>
          </Row>
        }
        detail={intro ? t(intro.work) : undefined}
        trailing={intro ? <Icon name="forward" /> : undefined}
        selected={current ? current.id === user.id : undefined}
        onClick={() => choose(user.id)}
      />
    );
  }

  if (!people.length) return null;
  if (current) return <List>{people.map(personRow)}</List>;

  const main: User[] = [];
  const drivers: User[] = [];
  const office: User[] = [];
  const shops: User[] = [];
  for (const user of people) {
    const path = landingPath(user.roles);
    if (introduction(user)) main.push(user);
    else if (path === "/driver") drivers.push(user);
    else if (path === "/shop") shops.push(user);
    else office.push(user);
  }
  const other = [
    { title: words.drivers, people: drivers },
    { title: screens.officeHome, people: office },
    { title: screens.shops, people: shops },
  ].filter(group => group.people.length);

  return (
    <Section title={t(words.demo)}>
      {!!main.length && <List>{main.map(personRow)}</List>}
      {!!other.length && (
        <Stack gap={2}>
          <Button
            variant="quiet"
            aria-expanded={expanded}
            icon={<Icon name={expanded ? "zoomOut" : "add"} />}
            onClick={() => setExpanded(!expanded)}
          >
            {t(words.otherViews)}
          </Button>
          {expanded && other.map(group => (
            <Section key={group.title.en} title={t(group.title)}>
              <List>{group.people.map(personRow)}</List>
            </Section>
          ))}
        </Stack>
      )}
    </Section>
  );
}
