"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { PhoneLink } from "@/components/links";
import { words as shared } from "@/components/strings";
import { recipientCodes } from "@/data";
import { CodeForm, type Issued } from "@/features/sign-in/CodeForm";
import { useLang } from "@/i18n";
import { Button, Dialog, Notice, Row, Stack, Text } from "@/ui";
import { Icon } from "@/ui/icons";
import { words } from "./strings";

/** Asks for a code sent to the recipient. Until it is right, this page does not know the private link. */
export function ContactDriver({ number, supportPhone }: { number: string; supportPhone: string }) {
  const { t } = useLang();
  const router = useRouter();
  const [opened, setOpened] = useState<Issued>();

  return (
    <>
      <Button size="large" full icon={<Icon name="message" />} onClick={() => setOpened(recipientCodes.current(number))}>
        {t(words.contact)}
      </Button>
      <Dialog open={!!opened} onClose={() => setOpened(undefined)} title={t(words.contact)} closeLabel={t(shared.close)}>
        {opened && (
          <CodeForm identity={number} initial={opened} codes={recipientCodes} action={t(words.next)}
            intro={<Text as="p">{t(words.why)}</Text>}
            closed={(
              <Stack>
                <Notice tone="bad" title={t(words.noCodes)}>{t(words.instead)}</Notice>
                <Row><PhoneLink phone={supportPhone} /></Row>
              </Stack>
            )}
            onVerified={path => { if (path) router.push(path); }} />
        )}
      </Dialog>
    </>
  );
}
