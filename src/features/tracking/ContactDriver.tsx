"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { words as shared } from "@/components/strings";
import { confirmRecipient } from "@/data";
import type { PublicTracking } from "@/domain/publicTracking";
import { countdown } from "@/features/sign-in/challenge";
import { useLang } from "@/i18n";
import { Button, Dialog, Field, Notice, Stack, Text, TextInput } from "@/ui";
import { Icon } from "@/ui/icons";
import { words } from "./strings";

type Props = { number: string; contact: NonNullable<PublicTracking["contact"]> };

/** The answer is checked in the domain. Until it is right, this page does not know the private link. */
export function ContactDriver({ number, contact: { ask, lockedUntil } }: Props) {
  const { t } = useLang();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<"needDigits" | "needEmail" | "incorrect">();
  const [now, setNow] = useState(() => Date.now());
  const wait = lockedUntil ? Math.ceil((Date.parse(lockedUntil) - now) / 1000) : 0;
  const locked = wait > 0;

  useEffect(() => {
    if (!open || !locked) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [open, locked]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const answer = String(new FormData(form).get("answer") ?? "").trim();
    // An unfinished answer is not a wrong one, so it does not use up a try.
    if (ask === "digits" && (answer.match(/\p{Nd}/gu) ?? []).length < 4) return setError("needDigits");
    if (!answer) return setError("needEmail");
    const result = confirmRecipient(number, answer);
    if (result.status === "valid") return router.push(result.path);
    form.reset();
    form.querySelector("input")?.focus();
    setNow(Date.now());
    setError(result.status === "incorrect" ? "incorrect" : undefined);
  }

  return (
    <>
      <Button size="large" full icon={<Icon name="message" />}
        onClick={() => { setNow(Date.now()); setError(undefined); setOpen(true); }}>
        {t(words.contact)}
      </Button>
      <Dialog open={open} onClose={() => setOpen(false)} title={t(words.contact)} closeLabel={t(shared.close)}>
        {locked ? (
          <Stack>
            <Notice tone="bad" title={t(words.locked)} />
            <Text>{t(words.retryIn, { time: countdown(wait) })}</Text>
          </Stack>
        ) : (
          <form noValidate onSubmit={submit} onChange={() => setError(undefined)}>
            <Stack>
              <Field label={t(ask === "digits" ? words.digits : words.email)} hint={t(words.why)} error={error && t(words[error])}>
                <TextInput name="answer" dir="ltr" autoFocus autoComplete="off" autoCapitalize="none" spellCheck={false}
                  inputMode={ask === "digits" ? "numeric" : "email"} />
              </Field>
              <Button type="submit" size="large" full>{t(words.next)}</Button>
            </Stack>
          </form>
        )}
      </Dialog>
    </>
  );
}
