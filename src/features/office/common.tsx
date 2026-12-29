"use client";

import { Suspense, useState, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { ConfirmDialog, NeedsRole } from "@/components";
import { useActor, useAppState, useCurrentUser, useNow, useRun } from "@/data";
import { can, shopsFor, usersFor, type AppState, type Command, type Role, type Text2 } from "@/domain";
import { errorText, useLang } from "@/i18n";
import {
  Button, CodeInput, Dialog, EmptyState, Field, Ltr, Notice, Skeleton, Stack, Text, TextInput,
  type WorkspaceProps,
} from "@/ui";
import { Icon } from "@/ui/icons";
import { westernDigits } from "./helpers";
import { w } from "./strings";

export function Office({ children, roles }: { children: ReactNode; roles: Role[] }) {
  return <NeedsRole roles={roles}><Suspense fallback={<Skeleton />}>{children}</Suspense></NeedsRole>;
}

export function change(values: Record<string, string | null>, replace = false) {
  const url = new URL(window.location.href);
  for (const [key, value] of Object.entries(values)) {
    if (value) url.searchParams.set(key, value);
    else url.searchParams.delete(key);
  }
  if (replace) window.history.replaceState(null, "", url);
  else window.history.pushState(null, "", url);
}

export function useOffice() {
  const state = useAppState();
  const actor = useActor();
  const self = useCurrentUser()!;
  const now = useNow();
  const params = useSearchParams();
  const { t, lang, say } = useLang();
  const shops = shopsFor(state, actor);
  const users = usersFor(state, actor);
  const allowed = (type: Command["type"]) => can(state, actor, type);
  function panel(key: string, title: string, children: ReactNode, onClose: () => void): WorkspaceProps["side"] {
    return {
      title, closeLabel: t(w.back), onClose,
      children: <div key={key}>
        <div className="hidden min-h-11 items-center ps-12 pe-4 lg:flex">
          <Text as="h2" strong>{title}</Text>
        </div>
        <Stack className="p-4 lg:pt-2">{children}</Stack>
      </div>,
    };
  }
  return { t, lang, say, state, actor, self, now, allowed, params, panel, shops, users };
}

export function Missing() {
  return <EmptyState title={useLang().t(errorText.not_found)} />;
}

export { Disclosure } from "@/components";

type ActionOptions = {
  verify?: boolean;
  confirm?: { title: Text2; detail: ReactNode };
  after?: (state: AppState) => void;
  success?: Text2;
};

export function useAction() {
  const { t } = useLang();
  const run = useRun();
  const [error, setError] = useState<Text2>();
  const [pending, setPending] = useState<{ command: Command; options: ActionOptions }>();
  const [done, setDone] = useState(false);
  function commit(command: Command, options: ActionOptions) {
    setPending(undefined);
    const result = run(command, { success: options.success ?? w.saved });
    if (!result.ok) return setError(errorText[result.error.code]);
    setError(undefined);
    setDone(true);
    options.after?.(result.value);
  }
  function submit(command: Command, options: ActionOptions = {}) {
    setError(undefined);
    setDone(false);
    if (options.verify || options.confirm) setPending({ command, options });
    else commit(command, options);
  }
  const close = () => setPending(undefined);
  const feedback = <>
    {error && <Notice tone="bad" title={t(error)} />}
    {pending?.options.verify ? <Verification onClose={close} onVerify={() => commit(pending.command, pending.options)} />
      : pending?.options.confirm && <ConfirmDialog open title={t(pending.options.confirm.title)}
          onClose={close} onConfirm={() => commit(pending.command, pending.options)} confirmLabel={t(w.confirm)}>
          {pending.options.confirm.detail}
        </ConfirmDialog>}
  </>;
  return { submit, feedback, setError, done, pending: !!pending };
}

// Staff have an authenticator. Shops know this check as the code they sign in with, so they pass their own words.
export function Verification({ title = w.pretendCode, label = w.code, onClose, onVerify }: {
  title?: Text2; label?: Text2; onClose: () => void; onVerify: () => void;
}) {
  const { t } = useLang();
  const [code] = useState(() => String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, "0"));
  const [invalid, setInvalid] = useState(false);
  return <Dialog open title={t(title)} closeLabel={t(w.back)} onClose={onClose}>
    <form noValidate onSubmit={event => {
      event.preventDefault();
      if (new FormData(event.currentTarget).get("code") === code) onVerify();
      else setInvalid(true);
    }}>
      <Stack>
        <Text strong size="title"><Ltr>{code}</Ltr></Text>
        <Field label={t(label)} error={invalid && t(w.wrongCode)}>
          <CodeInput name="code" required autoFocus onChange={() => setInvalid(false)} />
        </Field>
        <Button type="submit" icon={<Icon name="lock" />}>{t(w.verify)}</Button>
      </Stack>
    </form>
  </Dialog>;
}

export function Save({ label = w.save, disabled, secondary }: { label?: Text2; disabled?: boolean; secondary?: boolean }) {
  return <Button type="submit" full disabled={disabled} variant={secondary ? "secondary" : "primary"}>
    {useLang().t(label)}
  </Button>;
}

// WebKit localizes number inputs even when the field's language is English.
export function NumericInput({ decimal = false, ...props }: React.ComponentProps<typeof TextInput> & { decimal?: boolean }) {
  return <TextInput {...props} dir="ltr" inputMode={decimal ? "decimal" : "numeric"}
    pattern={decimal ? "-?[0-9]+([.][0-9]+)?" : "[0-9]+"}
    onChange={event => {
      const input = event.currentTarget;
      const text = westernDigits(input.value);
      if (text !== input.value) input.value = text;
    }} />;
}

export function Names({ value, field = "name", en = w.nameEn, ar = w.nameAr }: {
  value?: Text2; field?: string; en?: Text2; ar?: Text2;
}) {
  const { t, lang } = useLang();
  // Existing translations stay in the form when switching language. A new
  // record still needs both names from the person creating it.
  return <>
    <div hidden={!!value && lang !== "en"}>
      <Field label={t(en)}><TextInput dir="ltr" required={!value || lang === "en"} name={field + "En"} defaultValue={value?.en} /></Field>
    </div>
    <div hidden={!!value && lang !== "ar"}>
      <Field label={t(ar)}><TextInput dir="rtl" required={!value || lang === "ar"} name={field + "Ar"} defaultValue={value?.ar} /></Field>
    </div>
  </>;
}

export function download(filename: string, csv: string | null) {
  if (csv === null) return;
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  link.download = filename + ".csv";
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
