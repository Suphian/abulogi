"use client";

import { useState, type FormEvent } from "react";
import { useRun } from "@/data";
import { isEditable, type ErrorCode, type Issue, type Parcel } from "@/domain";
import { errorText, issueTopic, useLang } from "@/i18n";
import { Button, Dialog, Field, Ltr, Notice, Row, Select, Stack, Text, TextArea } from "@/ui";
import { Icon } from "@/ui/icons";
import { pickupAvailable } from "./presentation";
import { shipmentPath, useShop } from "./shop";
import { words } from "./strings";

type Action = "cancel" | "askReturn" | "help";

export function ParcelActions({ parcel, panel }: { parcel: Parcel; panel?: boolean }) {
  const { t } = useLang();
  const { allowed } = useShop();
  const run = useRun();
  const [action, setAction] = useState<Action>();
  const [justRequested, setJustRequested] = useState(false);
  const [error, setError] = useState<ErrorCode>();
  const editable = isEditable(parcel);
  const pickup = allowed("requestPickup") && pickupAvailable(parcel);
  const canReturn = allowed("requestReturn") && !parcel.returnRequest &&
    ["picked_up", "out_for_delivery", "attempt_failed"].includes(parcel.status);
  const path = shipmentPath(parcel.id);

  function request() {
    const result = run({ type: "requestPickup", parcelIds: [parcel.id] }, { success: words.requested });
    setJustRequested(result.ok);
    setError(result.ok ? undefined : result.error.code);
  }

  return (
    <Stack gap={2}>
      {error && <Notice tone="bad" title={t(errorText[error])} />}
      <Row gap={2}>
        {editable && (
          <Button href={path + "/label"} icon={<Icon name="print" />}
            variant={panel || pickup ? "secondary" : "primary"}>{t(words.printLabel)}</Button>
        )}
        {pickup && (
          <Button variant={panel ? "secondary" : "primary"} onClick={request}>{t(words.requestPickup)}</Button>
        )}
        {editable && parcel.pickupRequested && (
          <Row gap={1}><Icon name="confirmed" play={justRequested} /><Text tone="muted">{t(words.requested)}</Text></Row>
        )}
        {editable && allowed("editParcel") && <Button href={path + "/edit"} variant="quiet">{t(words.edit)}</Button>}
        {editable && allowed("cancelParcel") &&
          <Button variant="quiet" onClick={() => setAction("cancel")}>{t(words.cancel)}</Button>}
        {canReturn && <Button variant="secondary" onClick={() => setAction("askReturn")}>{t(words.askReturn)}</Button>}
        {allowed("openIssue") && <Button variant="quiet" onClick={() => setAction("help")}>{t(words.help)}</Button>}
      </Row>
      {action && <RequestDialog action={action} id={parcel.id} close={() => setAction(undefined)} />}
    </Stack>
  );
}

function RequestDialog({ action, id, close }: { action: Action; id: string; close: () => void }) {
  const { t } = useLang();
  const run = useRun();
  const [kind, setKind] = useState<Issue["kind"]>("help");
  const [topic, setTopic] = useState<Issue["topic"]>("where_is_it");
  const [error, setError] = useState<ErrorCode>();
  const help = action === "help";
  const cancel = action === "cancel";

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const note = String(new FormData(event.currentTarget).get("note") ?? "").trim();
    const result = run(help
      ? { type: "openIssue", parcelId: id, kind, topic, note }
      : { type: cancel ? "cancelParcel" : "requestReturn", parcelId: id, reason: note },
    { success: help ? words.opened : cancel ? words.cancelled : words.returnAsked });
    if (!result.ok) return setError(result.error.code);
    close();
  }

  return (
    <Dialog open onClose={close} title={t(words[action])} closeLabel={t(words.close)}>
      <form onSubmit={submit} noValidate>
        <Stack>
          <Text strong><Ltr>{id}</Ltr></Text>
          {cancel && <Text>{t(words.irreversible)}</Text>}
          {help && <>
            <Field label={t(words.kind)}>
              <Select value={kind} onChange={e => setKind(e.currentTarget.value as Issue["kind"])}
                options={[{ value: "help", label: t(words.support) }, { value: "claim", label: t(words.claim) }]} />
            </Field>
            <Field label={t(words.topic)}>
              <Select value={topic} onChange={e => setTopic(e.currentTarget.value as Issue["topic"])}
                options={Object.entries(issueTopic).map(([value, label]) => ({ value, label: t(label) }))} />
            </Field>
          </>}
          <Field label={t(help ? words.note : words.reason)}
            error={error === "missing_field" && t(words.required)}>
            <TextArea required dir="auto" name="note" onChange={() => setError(undefined)} />
          </Field>
          {error && error !== "missing_field" && <Notice tone="bad" title={t(errorText[error])} />}
          <Button type="submit" variant={cancel ? "danger" : "secondary"}>
            {t(cancel ? words.cancel : words.send)}
          </Button>
        </Stack>
      </form>
    </Dialog>
  );
}
