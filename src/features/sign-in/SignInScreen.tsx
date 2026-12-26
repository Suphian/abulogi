"use client";

import { useId, useState, type FormEvent } from "react";
import { PersonSwitcher } from "@/components";
import { signIn, useAppState } from "@/data";
import type { Text2 } from "@/domain";
import { errorText, useLang } from "@/i18n";
import {
  Button, Card, Dialog, Field, Ltr, Notice, PageHeader, PasswordInput,
  PhoneInput, Row, Stack, Tabs, Text, TextInput,
} from "@/ui";
import { EntryLayout } from "@/ui/identity";
import { CodeForm } from "./CodeForm";
import { requestCode } from "./codes";
import { identityFor, personFor, type Method } from "./identity";
import { demoPassword, help, words } from "./strings";

type Step =
  | { kind: "details" }
  | { kind: "code"; identity: string; initial: ReturnType<typeof requestCode> }
  | { kind: "invite"; userId: string }
  | { kind: "problem"; message: Text2 };

export function SignInScreen() {
  const { t } = useLang();
  const { users } = useAppState();
  const panelId = useId();
  const [method, setMethod] = useState<Method>("phone");
  const [step, setStep] = useState<Step>({ kind: "details" });

  function finish(userId: string) {
    const result = signIn(userId);
    if (result.ok) return;
    const code = result.error.code;
    const suspended = users.some(user => user.id === userId && user.status === "suspended");
    const message = suspended ? words.suspended : code === "not_found" ? words.failed : errorText[code];
    setStep({ kind: "problem", message });
  }

  function verified(identity: string) {
    const user = personFor(users, method, identity);
    if (!user) setStep({ kind: "problem", message: words.failed });
    else if (user.status === "invited") setStep({ kind: "invite", userId: user.id });
    else finish(user.id);
  }

  return (
    <EntryLayout shortcuts={<PersonSwitcher />}>
      <PageHeader title={t(words.title)} />
      <Card>
        <Stack>
          <Tabs<Method>
            label={t(words.method)}
            options={[
              { value: "phone", label: t(words.phoneTab), controls: panelId },
              { value: "staff", label: t(words.staffTab), controls: panelId },
            ]}
            value={method}
            onChange={(next: Method) => {
              setMethod(next);
              setStep({ kind: "details" });
            }}
          />
          <Stack id={panelId} role="tabpanel" aria-label={t(method === "phone" ? words.phoneTab : words.staffTab)}>
            {step.kind === "details" && (
              <DetailsForm
                key={method}
                method={method}
                onStart={identity => setStep({ kind: "code", identity, initial: requestCode(identity) })}
              />
            )}
            {step.kind === "code" && (
              <CodeForm
                method={method}
                identity={step.identity}
                initial={step.initial}
                onVerified={() => verified(step.identity)}
              />
            )}
            {step.kind === "invite" && (
              <>
                <Text as="h2" size="lead" strong>{t(words.invitation)}</Text>
                <Button full onClick={() => finish(step.userId)}>{t(words.accept)}</Button>
              </>
            )}
            {step.kind === "problem" && <Notice tone="bad" title={t(step.message)} />}
            {step.kind !== "details" && (
              <Button variant="secondary" full onClick={() => setStep({ kind: "details" })}>
                {t(words.back)}
              </Button>
            )}
            <Recovery method={method} />
          </Stack>
        </Stack>
      </Card>
    </EntryLayout>
  );
}

function DetailsForm({ method, onStart }: { method: Method; onStart: (identity: string) => void }) {
  const { t } = useLang();
  const [error, setError] = useState<"badPhone" | "badEmail" | "badPassword">();
  const phone = method === "phone";

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const identity = identityFor(method, String(data.get("identity") ?? ""));
    if (!identity) return setError(phone ? "badPhone" : "badEmail");
    if (!phone && data.get("password") !== demoPassword) return setError("badPassword");
    onStart(identity);
  }

  return (
    <form noValidate onSubmit={submit} onChange={() => setError(undefined)}>
      <Stack>
        {phone ? (
          <Field label={t(words.phone)} error={error === "badPhone" && t(words.badPhone)}>
            <PhoneInput required name="identity" />
          </Field>
        ) : (
          <>
            <Field label={t(words.email)} error={error === "badEmail" && t(words.badEmail)}>
              <TextInput name="identity" type="email" dir="ltr" autoComplete="email" required />
            </Field>
            <Field
              label={t(words.password)}
              hint={t(words.pretendPassword)}
              error={error === "badPassword" && t(words.badPassword)}
            >
              <PasswordInput name="password" autoComplete="off" required />
            </Field>
          </>
        )}
        <Button type="submit" full>{t(phone ? words.getCode : words.next)}</Button>
      </Stack>
    </form>
  );
}

function Recovery({ method }: { method: Method }) {
  const { t } = useLang();
  const { settings } = useAppState();
  const [topic, setTopic] = useState<keyof typeof help>();
  const recovery = method === "phone" ? "phone" : "password";
  const selected = help[topic ?? recovery];
  return (
    <Row gap={1} className="justify-between">
      <Button variant="quiet" onClick={() => setTopic(recovery)}>{t(help[recovery].title)}</Button>
      <Button variant="quiet" onClick={() => setTopic("support")}>{t(help.support.title)}</Button>
      <Dialog
        open={!!topic}
        onClose={() => setTopic(undefined)}
        closeLabel={t(words.close)}
        title={t(selected.title)}
      >
        <Stack>
          <Text as="p">{t(selected.detail)}</Text>
          {topic === "support" && <Ltr>{settings.supportPhone}</Ltr>}
        </Stack>
      </Dialog>
    </Row>
  );
}
