"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Money } from "@/components";
import { PackagePhoto } from "@/components/PackagePhoto";
import { useAppState, useCurrentUser, useRun } from "@/data";
import { storedItem } from "@/data/storage";
import { nextStep, type DomainError, type Parcel, type PaymentMethod } from "@/domain";
import { errorText, parcelStatus, useLang } from "@/i18n";
import {
  Button, Checkbox, EmptyState, Field, Ltr, MoneyInput, Notice, RadioCards, Row, SignaturePad,
  Stack, Text, TextInput, Workspace,
} from "@/ui";
import { Icon } from "@/ui/icons";
import { MissingStop, usePermission, useStop } from "./driver";
import { Failure } from "./Failure";
import { emptyDraft, paymentHint, validDraft, type Draft } from "./payment";
import { outstanding, stopPath } from "./route";
import { words } from "./strings";

export function CompleteScreen({ id }: { id: string }) {
  const { t } = useLang();
  const parcel = useStop(id);
  const user = useCurrentUser()!;
  const allowed = usePermission();
  const [saved, setSaved] = useState<"payment" | "delivery" | null>(null);
  const rest = parcel?.status === "delivered";
  const due = parcel ? outstanding(parcel) : 0;
  const ready = parcel && (rest ? due > 0 && allowed("recordPayment")
    : nextStep(parcel) === "deliver" && allowed("completeDelivery"));
  const key = ["abulogi.driver", user.id, id, parcel?.holderSince, rest, due].join(".");
  return (
    <Workspace width="reading" title={t(rest && due > 0 && !saved ? words.rest : words.complete)}
      back={{ href: parcel ? stopPath(id) : "/driver", label: t(parcel ? words.stop : words.stops) }}>
      {!parcel ? <MissingStop /> : saved ? (
        <Stack gap={4} role="status">
          <Row>
            <Icon name={saved === "payment" ? "cashReceived" : "parcelDelivered"} play size="large" />
            <Text as="h2" size="display" strong>{t(saved === "payment" ? words.paymentSaved : words.delivered)}</Text>
          </Row>
          <Ltr>{id}</Ltr>
          {due > 0 && (
            <>
              <Row>{t(words.still)}<Money agorot={due} /></Row>
              <Button variant="secondary" onClick={() => setSaved(null)}>{t(words.rest)}</Button>
            </>
          )}
          <Button href="/driver" size="large" full>{t(words.next)}</Button>
        </Stack>
      ) : ready ? (
        <Collection key={key} draftKey={key} parcel={parcel} due={due} rest={rest}
          onSaved={() => setSaved(rest ? "payment" : "delivery")} />
      ) : (
        <EmptyState title={t(parcelStatus[parcel.status])}
          detail={parcel.hold ? t(errorText.on_hold) : undefined}
          action={<Button href={stopPath(id)}>{t(words.stop)}</Button>} />
      )}
    </Workspace>
  );
}

function Collection({ draftKey, parcel, due, rest, onSaved }: {
  draftKey: string; parcel: Parcel; due: number; rest: boolean; onSaved: () => void;
}) {
  const { t, say } = useLang();
  const run = useRun();
  const router = useRouter();
  const { settings } = useAppState();
  const [storage] = useState(() => storedItem(() => sessionStorage, draftKey, validDraft));
  const [draft, setDraft] = useState(() => storage.read() ?? emptyDraft);
  const [attempted, setAttempted] = useState(false);
  const [error, setError] = useState<DomainError>();
  const prepaid = parcel.payment === "prepaid";
  const hint = paymentHint(draft.amount, due, rest || settings.allowPartPayment);
  const messages = {
    empty: words.nothing, zero: words.nothing, invalid: errorText.bad_amount,
    over: words.over, full: errorText.part_payment_off,
  };
  const amountError = hint.error && (attempted || hint.error !== "empty") && t(messages[hint.error]);
  const partial = !!hint.remaining;
  const blocked = hint.error === "over" || hint.error === "full" || hint.error === "zero";

  function change(fields: Partial<Draft>) {
    const next = { ...draft, ...fields };
    storage.write(next);
    setDraft(next);
    setError(undefined);
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAttempted(true);
    if (!prepaid && (hint.error || !draft.number.trim() || (!rest && partial && !draft.partReason.trim()))) return;
    if (!rest && (!draft.signedBy.trim() || !draft.signaturePath)) return;
    const receipt = hint.amount !== undefined ? {
      method: draft.method, number: draft.number, amountAgorot: hint.amount, paper: draft.paper,
    } : undefined;
    const parcelId = parcel.id;
    const result = run(rest && receipt ? { type: "recordPayment", parcelId, receipt } : {
      type: "completeDelivery", parcelId, signedBy: draft.signedBy, signaturePath: draft.signaturePath,
      receipt: prepaid ? undefined : receipt, partReason: partial ? draft.partReason.trim() : undefined,
    }, { success: rest ? words.paymentSaved : words.delivered });
    if (!result.ok) return setError(result.error);
    storage.write(null);
    onSaved();
  }

  return (
    <form noValidate onSubmit={save} autoComplete="off">
      <Stack gap={3}>
        <Row>
          <Ltr>{parcel.id}</Ltr>
          <Text tone="muted"><bdi>{say(parcel.buyer.name || parcel.contents)}</bdi></Text>
        </Row>
        {storage.memoryOnly && <Notice tone="warn" title={t(words.draftWarning)} />}
        {prepaid ? <Notice tone="good" title={t(words.prepaid)} /> : (
          <>
            <Row className="justify-between">
              <Text tone="muted">{t(rest ? words.still : words.collect)}</Text>
              <Text size="display" strong><Money agorot={due} /></Text>
            </Row>
            <Field label={t(words.paidBy)}>
              <RadioCards<PaymentMethod> name="method" value={draft.method} onChange={method => change({ method })}
                className="grid-cols-2" options={[
                  { value: "cash", title: t(words.cash) },
                  { value: "electronic", title: t(words.electronic) },
                ]} />
            </Field>
            <Field label={t(words.amount)} error={amountError}>
              <MoneyInput required value={draft.amount}
                onChange={e => change({ amount: e.currentTarget.value })} />
            </Field>
            {partial && (
              <>
                <Row aria-live="polite" className="justify-between">
                  <Text tone="warn">{t(words.still)}</Text>
                  <Money agorot={hint.remaining!} />
                </Row>
                {!rest && (
                  <Field label={t(words.part)} error={attempted && !draft.partReason.trim() && t(errorText.part_reason_required)}>
                    <TextInput required dir="auto" value={draft.partReason}
                      onChange={e => change({ partReason: e.currentTarget.value })} />
                  </Field>
                )}
              </>
            )}
            {blocked && !rest && <Failure parcel={parcel} onSaved={() => {
              storage.write(null);
              router.replace(stopPath(parcel.id));
            }} />}
            <Field label={t(words.receipt)} error={error?.field === "number" ? t(errorText[error.code])
              : attempted && !draft.number.trim() && t(errorText.receipt_required)}>
              <TextInput required dir="ltr" value={draft.number}
                onChange={e => change({ number: e.currentTarget.value })} />
            </Field>
            <Checkbox label={t(words.paper)} checked={draft.paper}
              onChange={e => change({ paper: e.currentTarget.checked })} />
          </>
        )}
        {!rest && (
          <>
            <PackagePhoto parcel={parcel} driver stage="delivery" />
            <Field label={t(words.signer)} error={attempted && !draft.signedBy.trim() && t(words.nameRequired)}>
              <TextInput required dir="auto" value={draft.signedBy}
                onChange={e => change({ signedBy: e.currentTarget.value })} />
            </Field>
            <div className="max-w-md">
              <SignaturePad label={t(words.signature)} clearLabel={t(words.clear)} value={draft.signaturePath}
                onChange={signaturePath => change({ signaturePath })} />
              {attempted && !draft.signaturePath && <Notice tone="bad" title={t(words.signRequired)} />}
            </div>
          </>
        )}
        {error && error.field !== "number" && <Notice tone="bad" title={t(errorText[error.code])} />}
        <Button type="submit" disabled={!prepaid && blocked} full size="large">
          {t(rest ? words.rest : words.finish)}
        </Button>
      </Stack>
    </form>
  );
}
