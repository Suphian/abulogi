"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { signIn, useAppState, useCurrentUser } from "@/data";
import { demoBuyerToken } from "@/domain/seed";
import type { User } from "@/domain";
import { errorText, role, useLang } from "@/i18n";
import { Avatar, Button, Dialog, List, ListRow, Row, Section, Text, useToast } from "@/ui";
import { Icon } from "@/ui/icons";
import { landingPath } from "./navigation";
import { words } from "./strings";

// Only the pre-made demo accounts have a shortcut. New invitations go through verification.
const demoIds = [
  "u-owner", "u-dispatch", "u-driver-1", "u-driver-2", "u-finance", "u-approver", "u-admin",
  "u-shop-shoes", "u-shop-phones", "u-shop-home",
];

export function PersonSwitcher({ onSwitch }: { onSwitch?: () => void }) {
  const { t } = useLang();
  const state = useAppState();
  const { users } = state;
  const current = useCurrentUser();
  const toast = useToast();
  const router = useRouter();
  const [group, setGroup] = useState<"merchant" | "driver" | "staff">();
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
    return (
      <ListRow
        key={user.id}
        leading={!current ? (
          <span aria-hidden="true"><Avatar name={t(user.name)} size="large" hue={([2, 4, 5, 6] as const)[index % 4]} /></span>
        ) : undefined}
        title={
          <Row gap={2} className="justify-between">
            <span>{t(user.name)}</span>
            <Text tone="muted" size="small">
              {user.roles.map(r => t(role[r])).join(t(words.listSeparator))}
            </Text>
          </Row>
        }
        selected={current ? current.id === user.id : undefined}
        onClick={() => choose(user.id)}
      />
    );
  }

  if (current) return <List>{people.map(personRow)}</List>;

  const groups = {
    merchant: { title: words.merchantPlatform, people: [] as User[] },
    driver: { title: words.driverPlatform, people: [] as User[] },
    staff: { title: words.internal, people: [] as User[] },
  };
  for (const user of people) {
    const path = landingPath(user.roles);
    groups[path === "/shop" ? "merchant" : path === "/driver" ? "driver" : "staff"].people.push(user);
  }
  const token = demoBuyerToken(state);
  const active = group && groups[group];

  return (
    <Section title={t(words.demo)}>
      <List>
        {!!groups.merchant.people.length && (
          <ListRow title={t(words.merchantPlatform)} detail={t(words.merchantWork)}
            leading={<Icon name="shop" />} trailing={<Icon name="forward" />} onClick={() => setGroup("merchant")} />
        )}
        {!!groups.driver.people.length && (
          <ListRow title={t(words.driverPlatform)} detail={t(words.driverWork)}
            leading={<Icon name="truck" />} trailing={<Icon name="forward" />} onClick={() => setGroup("driver")} />
        )}
        {token && (
          <ListRow title={t(words.customerPlatform)} detail={t(words.customerWork)}
            leading={<Icon name="parcel" />} trailing={<Icon name="forward" />}
            href={"/b/" + encodeURIComponent(token)} />
        )}
      </List>
      {!!groups.staff.people.length && (
        <Button variant="quiet" icon={<Icon name="users" />} onClick={() => setGroup("staff")}>
          {t(words.internal)}
        </Button>
      )}
      {active && (
        <Dialog open title={t(active.title)} closeLabel={t(words.close)} onClose={() => setGroup(undefined)}>
          <List>{active.people.map(personRow)}</List>
        </Dialog>
      )}
    </Section>
  );
}
