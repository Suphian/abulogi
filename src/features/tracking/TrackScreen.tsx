"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent, type ReactNode } from "react";
import { LanguageToggle, WindowText } from "@/components";
import { words as shared } from "@/components/strings";
import { useAppState, useCurrentUser } from "@/data";
import { publicTracking, type PublicTracking } from "@/domain/publicTracking";
import { showTrackingNumber } from "@/domain/trackingNumber";
import { useLang } from "@/i18n";
import { Button, Divider, Facts, Field, Ltr, PageHeader, Row, Stack, Text, TextInput } from "@/ui";
import { Masthead } from "@/ui/identity";
import { ContactDriver } from "./ContactDriver";
import { OneBrowserNote } from "./OneBrowserNote";
import { PackagePlace } from "./PackagePlace";
import { Steps } from "./Steps";
import { steps, words } from "./strings";

/** Next passes on this part of the address still encoded. A mistyped one may not decode. */
function readable(part: string) {
  try { return decodeURIComponent(part); } catch { return part; }
}

/** Anyone can open this, so everything on it comes from publicTracking(). */
export function TrackScreen({ typed: part = "" }: { typed?: string }) {
  const typed = readable(part);
  const state = useAppState();
  const view = typed ? publicTracking(state, typed) : null;
  return view ? <Page><Progress key={view.number} view={view} /></Page> : <Page><Find key={typed} typed={typed} /></Page>;
}

function Page({ children }: { children: ReactNode }) {
  const { t } = useLang();
  const user = useCurrentUser();
  return (
    <main className="flex flex-col gap-4 pb-6">
      <Masthead label={t(shared.app)} slogan={t(shared.slogan)} badge={t(shared.prototype)} action={<LanguageToggle />} compact />
      <div className="mx-auto w-full max-w-xl px-4">{children}</div>
      <Row className="justify-center">
        <Button variant="quiet" href={user ? "/" : "/sign-in"}>{t(user ? shared.home : shared.signIn)}</Button>
      </Row>
    </main>
  );
}

function Find({ typed }: { typed: string }) {
  const { t } = useLang();
  const state = useAppState();
  const router = useRouter();
  const [missing, setMissing] = useState(!!typed);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const found = publicTracking(state, String(new FormData(event.currentTarget).get("number") ?? ""));
    if (found) router.push("/track/" + found.number);
    else setMissing(true);
  }

  return (
    <form noValidate onSubmit={submit} onChange={() => setMissing(false)}>
      <Stack>
        <PageHeader title={t(words.track)} />
        <Field label={t(words.number)} error={missing && t(words.missing)}>
          <TextInput name="number" defaultValue={typed} dir="ltr" inputMode="numeric" autoComplete="off" />
        </Field>
        <Button type="submit" size="large" full>{t(words.open)}</Button>
        {missing && <OneBrowserNote />}
      </Stack>
    </form>
  );
}

function Progress({ view }: { view: PublicTracking }) {
  const { t } = useLang();
  const { status, contact } = view;
  const stopped = status === "cancelled" || status === "returning" || status === "returned";
  // Nobody is coming at that time any more, as on the private page.
  const missed = !!view.window && (view.onHold || status === "attempt_failed");

  return (
    <Stack>
      <div className="ui-highlight">
        <Text as="h1" size="title" strong>{t(view.shopName)}</Text>
        <span><Ltr>{showTrackingNumber(view.number)}</Ltr></span>
      </div>
      <Stack gap={1} aria-live="polite">
        <Text as="h2" size="display" strong>{t(view.onHold && !stopped ? words.paused : steps[status])}</Text>
        {stopped && <Text size="lead">{t(words.stopped)}</Text>}
      </Stack>
      <Stack gap="11px">
        <PackagePlace where={view.where} town={view.town} />
        <Facts items={[
          ...(stopped ? [] : [{ key: "window", label: t(missed ? words.original : words.window), value: <WindowText window={view.window} /> }]),
          { key: "town", label: t(words.town), value: t(view.town) },
        ]} />
      </Stack>
      {contact && <ContactDriver number={view.number} supportPhone={view.supportPhone} />}
      <Divider />
      <Steps steps={view.steps} />
      <Button variant="secondary" href="/track">{t(words.another)}</Button>
    </Stack>
  );
}
