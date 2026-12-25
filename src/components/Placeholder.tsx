"use client";

import { useLang } from "@/i18n";
import { Ltr, PageHeader, Pill } from "@/ui";
import { screens, words } from "./strings";

export function Placeholder({ screen, reference }: {
  screen: keyof typeof screens;
  reference?: string;
}) {
  const { t } = useLang();
  return (
    <PageHeader
      title={t(screens[screen])}
      detail={reference && <Ltr>{reference}</Ltr>}
      actions={<Pill tone="neutral">{t(words.planned)}</Pill>}
    />
  );
}
