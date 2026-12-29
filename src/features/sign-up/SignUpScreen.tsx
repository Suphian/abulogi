"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { accountsFor, signIn, signUp, useAppState } from "@/data";
import type { NewAccount, Text2 } from "@/domain";
import { mobile } from "@/domain/phone";
import { CodeForm } from "@/features/sign-in/CodeForm";
import { requestCode } from "@/features/sign-in/codes";
import { words as signInWords } from "@/features/sign-in/strings";
import { errorText, useLang } from "@/i18n";
import { Button, Card, Notice, PageHeader, Stack, useToast } from "@/ui";
import { EntryLayout } from "@/ui/identity";
import {
  clearDraft, confirm, isConfirmed, openStep, pickupFor, readDraft, stepAfter, stepBefore, writeDraft, type Draft, type Step,
} from "./draft";
import { AreasStep, PhoneStep, problemFor, ShopStep, VehicleStep, WhoStep } from "./steps";
import { words } from "./strings";

const titles: Record<Step, Text2> = {
  who: words.title, phone: words.yourPhone, code: words.enterCode,
  shop: words.yourShop, vehicle: words.aboutYou, areas: words.whereDeliver,
};
const address = (step: Step) => "/sign-up?step=" + step;

export function SignUpScreen() {
  const { t } = useLang();
  const router = useRouter();
  const toast = useToast();
  const { areas } = useAppState();
  const asked = useSearchParams().get("step");
  const body = useRef<HTMLDivElement>(null);
  // Checked against the time the page opened, so nobody is sent back to the code while typing.
  const [opened] = useState(() => Date.now());
  const [draft, setDraft] = useState(readDraft);
  const [sent, setSent] = useState<{ phone: string; initial: ReturnType<typeof requestCode> }>();
  const [invitation, setInvitation] = useState<{ userId: string; error?: Text2 }>();
  // As typed, with its country code. Accounts are matched without it.
  const typed = draft.phone ?? "";
  const phone = mobile(typed);
  const confirmed = isConfirmed(draft, phone, opened);
  const email = isConfirmed(draft, draft.email, opened) ? draft.email : undefined;
  const step = openStep(draft, asked, opened, sent?.phone === phone);
  const shown = useRef(step);

  // Each step has its own address, so the phone's Back button goes back one step.
  useEffect(() => {
    if (asked !== step) router.replace(address(step));
  }, [asked, step, router]);

  // Carry on from the first answer of a new step, not from the top of the page.
  useEffect(() => {
    if (shown.current === step) return;
    shown.current = step;
    (body.current?.querySelector<HTMLElement>("input:not([type=radio], [type=checkbox]), select") ?? body.current)
      ?.focus({ preventScroll: true });
  }, [step]);

  function save(next: Draft) {
    setDraft(next);
    writeDraft(next);
  }

  function choose(kind: NewAccount["kind"]) {
    const next = { ...draft, kind };
    save(next);
    router.push(address(stepAfter(next, "who", opened)));
  }

  function sendCode() {
    if (!phone) return { field: "phone", message: errorText.bad_phone };
    if (!confirmed) setSent({ phone, initial: requestCode(phone) });
    router.push(address(stepAfter(draft, "phone", opened)));
  }

  // Only the holder of the phone learns here whether it has an account.
  function verified() {
    if (!phone) return;
    const people = accountsFor(phone);
    if (people.length === 1 && people[0].status === "invited") return setInvitation({ userId: people[0].id });
    if (people.length) {
      writeDraft({ ...draft, known: typed });
      return router.replace("/sign-in");
    }
    save(confirm(draft, phone, Date.now()));
  }

  function accept(userId: string) {
    const result = signIn(userId);
    if (result.ok) clearDraft();
    else setInvitation({ userId, error: errorText[result.error.code] });
  }

  function finish(account: NewAccount) {
    if (!phone) return problemFor("bad_phone");
    const result = signUp({ phone: typed, ...(email && !accountsFor(email).length && { email }) },
      { name: draft.name ?? "", account });
    if (!result.ok) return problemFor(result.error.code, result.error.field);
    clearDraft();
    if (account.kind === "merchant") toast(t(words.created), "good");
  }

  if (invitation) {
    return (
      <EntryLayout shortcuts={null}>
        <PageHeader title={t(signInWords.invitation)} />
        <Card>
          <Stack>
            {invitation.error && <Notice tone="bad" title={t(invitation.error)} />}
            <Button full onClick={() => accept(invitation.userId)}>{t(signInWords.accept)}</Button>
          </Stack>
        </Card>
      </EntryLayout>
    );
  }

  const before = stepBefore(draft, step);
  const form = { draft, onChange: (values: Partial<Draft>) => save({ ...draft, ...values }) };
  return (
    <EntryLayout shortcuts={null}>
      <PageHeader title={t(titles[step])} back={before ? { href: address(before), label: t(words.back) }
        : { href: "/sign-in", label: t(words.signIn) }} />
      <Card>
        <div ref={body} tabIndex={-1}>
          {step === "who" && <WhoStep draft={draft} onChoose={choose} />}
          {step === "phone" && <PhoneStep {...form} email={email} confirmed={confirmed} onDone={sendCode} />}
          {step === "code" && sent && (
            <CodeForm identity={sent.phone} initial={sent.initial} action={t(words.next)} onVerified={verified} />
          )}
          {step === "shop" && (
            <ShopStep {...form} onDone={() => {
              const pickup = pickupFor(draft, areas);
              if (pickup.message) return pickup;
              return finish({ kind: "merchant", shopName: draft.shopName ?? "", pickup });
            }} />
          )}
          {step === "vehicle" && (
            <VehicleStep {...form} onDone={() => { router.push(address("areas")); return undefined; }} />
          )}
          {step === "areas" && (
            <AreasStep {...form} onDone={() => finish({ kind: "driver", vehicle: draft.vehicle!,
              areaIds: areas.filter(area => area.active && draft.areaIds?.includes(area.id)).map(area => area.id) })} />
          )}
        </div>
      </Card>
    </EntryLayout>
  );
}
