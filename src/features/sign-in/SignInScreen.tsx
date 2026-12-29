"use client";

import { useEffect, useState, type FormEvent } from "react";
import { PersonSwitcher } from "@/components";
import { signIn, useAppState } from "@/data";
import type { Text2 } from "@/domain";
import { errorText, useLang } from "@/i18n";
import {
  Button, Card, Dialog, Field, Notice, PageHeader, PasswordInput, PhoneInput, PhoneNumber,
  Row, Stack, Text,
} from "@/ui";
import { EntryLayout } from "@/ui/identity";
import { CodeForm } from "./CodeForm";
import { requestCode } from "./codes";
import { clearDraft, forgetKnown, keepContact, readDraft } from "@/features/sign-up/draft";
import { identityFor, peopleFor, personFor } from "@/domain/identity";
import { TrackLink } from "@/features/tracking/TrackLink";
import { demoPassword, help, words } from "./strings";

type Step =
  | { kind: "details" }
  | { kind: "code"; typed: string; identity: string; initial: ReturnType<typeof requestCode> }
  | { kind: "invite"; userId: string }
  | { kind: "new"; typed: string }
  | { kind: "problem"; message: Text2 };

export function SignInScreen() {
  const { t } = useLang();
  const { users } = useAppState();
  const [step, setStep] = useState<Step>({ kind: "details" });
  // A phone that turned out to have an account while signing up.
  const [known] = useState(() => readDraft().known);
  useEffect(() => {
    if (known) forgetKnown();
  }, [known]);

  function finish(userId: string) {
    const result = signIn(userId);
    if (result.ok) {
      if (known) clearDraft();
      return;
    }
    const code = result.error.code;
    const suspended = users.some(user => user.id === userId && user.status === "suspended");
    const message = suspended ? words.suspended : code === "not_found" ? words.failed : errorText[code];
    setStep({ kind: "problem", message });
  }

  function verified(identity: string, typed: string) {
    const user = personFor(users, identity);
    if (!user && !peopleFor(users, identity).length) {
      keepContact(typed);
      setStep({ kind: "new", typed });
    } else if (!user) setStep({ kind: "problem", message: words.failed });
    else if (user.status === "invited") setStep({ kind: "invite", userId: user.id });
    else finish(user.id);
  }

  return (
    <EntryLayout shortcuts={<PersonSwitcher />}>
      <PageHeader title={t(words.title)} />
      <Card>
        <Stack>
          {step.kind === "details" && (
            <DetailsForm
              known={known}
              onStart={(typed, identity) => setStep({ kind: "code", typed, identity, initial: requestCode(identity) })}
            />
          )}
          {step.kind === "code" && (
            <CodeForm
              identity={step.identity}
              initial={step.initial}
              onVerified={() => verified(step.identity, step.typed)}
            />
          )}
          {step.kind === "invite" && (
            <>
              <Text as="h2" size="lead" strong>{t(words.invitation)}</Text>
              <Button full onClick={() => finish(step.userId)}>{t(words.accept)}</Button>
            </>
          )}
          {step.kind === "new" && (
            <>
              <Notice tone="info" title={t(words.noAccount)}><PhoneNumber value={step.typed} /></Notice>
              <Button full href="/sign-up">{t(words.create)}</Button>
            </>
          )}
          {step.kind === "problem" && <Notice tone="bad" title={t(step.message)} />}
          {step.kind === "details" ? (
            <Button variant="secondary" full href="/sign-up">{t(words.create)}</Button>
          ) : (
            <Button variant="secondary" full onClick={() => setStep({ kind: "details" })}>
              {t(words.back)}
            </Button>
          )}
          <Recovery />
        </Stack>
      </Card>
      <TrackLink />
    </EntryLayout>
  );
}

function DetailsForm({ known, onStart }: { known?: string; onStart: (typed: string, identity: string) => void }) {
  const { t } = useLang();
  const [error, setError] = useState<"badIdentity" | "badPassword">();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const typed = String(data.get("identity") ?? "");
    const identity = identityFor(typed);
    if (!identity) return setError("badIdentity");
    if (!Object.values(demoPassword).includes(String(data.get("password")))) return setError("badPassword");
    onStart(typed, identity);
  }

  return (
    <form noValidate onSubmit={submit} onChange={() => setError(undefined)}>
      <Stack>
        {known && <Notice tone="info" title={t(words.known)} />}
        <Field label={t(words.identity)} error={error === "badIdentity" && t(words.badIdentity)}>
          <PhoneInput orEmail name="identity" defaultValue={known} autoComplete="username" autoCapitalize="none" spellCheck={false} required />
        </Field>
        <Field label={t(words.password)} hint={t(words.pretendPassword)}
          error={error === "badPassword" && t(words.badPassword)}>
          <PasswordInput name="password" autoComplete="off" required />
        </Field>
        <Button type="submit" full>{t(words.getCode)}</Button>
      </Stack>
    </form>
  );
}

function Recovery() {
  const { t } = useLang();
  const { settings } = useAppState();
  const [topic, setTopic] = useState<keyof typeof help>();
  const selected = help[topic ?? "password"];
  return (
    <Row gap={1} className="justify-between">
      <Button variant="quiet" onClick={() => setTopic("password")}>{t(help.password.title)}</Button>
      <Button variant="quiet" onClick={() => setTopic("phone")}>{t(help.phone.title)}</Button>
      <Button variant="quiet" onClick={() => setTopic("support")}>{t(help.support.title)}</Button>
      <Dialog
        open={!!topic}
        onClose={() => setTopic(undefined)}
        closeLabel={t(words.close)}
        title={t(selected.title)}
      >
        <Stack>
          <Text as="p">{t(selected.detail)}</Text>
          {topic === "support" && <PhoneNumber value={settings.supportPhone} />}
        </Stack>
      </Dialog>
    </Row>
  );
}
