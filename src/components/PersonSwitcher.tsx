"use client";

import { useRouter } from "next/navigation";
import { signIn, useAppState, useCurrentUser } from "@/data";
import { homePathFor } from "@/domain";
import { errorText, role, useLang } from "@/i18n";
import { List, ListRow, Row, Section, Text, useToast } from "@/ui";
import { words } from "./strings";

// Only the pre-made demo accounts have a shortcut. New invitations go through verification.
const demoIds = [
  "u-shop-shoes", "u-shop-phones", "u-shop-home", "u-dispatch", "u-driver-1", "u-driver-2",
  "u-finance", "u-approver", "u-admin", "u-owner",
];

export function PersonSwitcher({ onSwitch }: { onSwitch?: () => void }) {
  const { t } = useLang();
  const { users } = useAppState();
  const current = useCurrentUser();
  const toast = useToast();
  const router = useRouter();

  function choose(userId: string) {
    if (current?.id === userId) return onSwitch?.();
    const result = signIn(userId);
    if (!result.ok) return toast(t(errorText[result.error.code]), "bad");
    onSwitch?.();
    // On the sign-in page, Shell redirects for both codes and shortcuts.
    if (current) router.replace(homePathFor(result.value.roles));
  }

  return (
    <Section title={!current ? t(words.demo) : undefined}>
      <List>
        {demoIds.map(id => {
          const user = users.find(person => person.id === id);
          if (user?.status !== "active") return null;
          return (
            <ListRow
              key={id}
              title={
                <Row gap={2} className="justify-between">
                  <span>{t(user.name)}</span>
                  <Text tone="muted" size="small">
                    {user.roles.map(r => t(role[r])).join(t(words.listSeparator))}
                  </Text>
                </Row>
              }
              selected={current ? current.id === id : undefined}
              onClick={() => choose(id)}
            />
          );
        })}
      </List>
    </Section>
  );
}
