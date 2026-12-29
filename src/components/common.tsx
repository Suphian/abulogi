"use client";

import { Icon } from "@/ui/icons";
import type { ReactNode } from "react";
import { useLang } from "@/i18n";
import { Button, Dialog, Row, Stack, Text } from "@/ui";
import { words } from "./strings";

interface ConfirmDialogProps {
  open: boolean;
  title: ReactNode;
  children?: ReactNode;
  onClose: () => void;
  onConfirm: () => void;
  confirmLabel?: string;
  danger?: boolean;
}

export function ConfirmDialog({
  open, title, children, onClose, onConfirm, confirmLabel, danger,
}: ConfirmDialogProps) {
  const { t } = useLang();
  return (
    <Dialog
      open={open}
      title={title}
      onClose={onClose}
      closeLabel={t(words.close)}
      footer={
        <Row gap={2} className="justify-end">
          <Button variant="secondary" onClick={onClose}>{t(words.cancel)}</Button>
          <Button variant={danger ? "danger" : "primary"} onClick={onConfirm}>
            {confirmLabel ?? t(words.confirm)}
          </Button>
        </Row>
      }
    >
      {children}
    </Dialog>
  );
}

export function SimulatedNote({ children }: { children?: ReactNode }) {
  const { t } = useLang();
  return <Text as="p" tone="muted">{children ?? t(words.pretend)}</Text>;
}

export function Disclosure({ title, children, open }: { title: ReactNode; children: ReactNode; open?: boolean }) {
  return (
    <details open={open} onInvalidCapture={event => { event.currentTarget.open = true; }}>
      <summary className="min-h-11 py-3"><Text strong>{title}</Text></summary>
      <Stack gap={3} className="pb-3">{children}</Stack>
    </details>
  );
}

export function LanguageToggle() {
  const { lang, setLang, t } = useLang();
  const next = lang === "en" ? "ar" : "en";
  return (
    <Button variant="quiet" lang={next} icon={<Icon name="language" />} onClick={() => setLang(next)}>
      {t(words.language)}
    </Button>
  );
}
