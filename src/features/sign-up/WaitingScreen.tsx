"use client";

import { PhoneLink } from "@/components/links";
import { words as shell } from "@/components/strings";
import { signOut, useAppState } from "@/data";
import type { User } from "@/domain";
import { userStatus, useLang } from "@/i18n";
import { Button, Card, PageHeader, Row, Stack, Text } from "@/ui";
import { EntryLayout } from "@/ui/identity";
import { words } from "./strings";

/** All a driver sees until staff approve them. */
export function WaitingScreen({ person }: { person: User }) {
  const { t } = useLang();
  const { settings } = useAppState();
  return (
    <EntryLayout shortcuts={null}>
      <PageHeader title={t(person.status === "declined" ? words.declined : userStatus.pending)} />
      <Card>
        <Stack>
          <Text as="p">{t(words.callUs)}</Text>
          <Row className="justify-between">
            <PhoneLink phone={settings.supportPhone} />
            <Button variant="quiet" onClick={signOut}>{t(shell.signOut)}</Button>
          </Row>
        </Stack>
      </Card>
    </EntryLayout>
  );
}
