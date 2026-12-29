"use client";

import { useState, type FormEvent } from "react";
import { useRun } from "@/data";
import { isEditable, issuesFor, type ErrorCode, type Issue, type Parcel } from "@/domain";
import { inspectionFor } from "@/domain/merchantHistory";
import { errorText, issueTopic, useLang } from "@/i18n";
import { Button, Dialog, Field, Ltr, Notice, Row, Select, Stack, Text, TextArea } from "@/ui";
import { Icon } from "@/ui/icons";
import { pickupQrPath } from "./pickupQr";
import { pickupAvailable } from "./presentation";
import { ReturnInspection } from "./returns/ReturnInspection";
import { inspection } from "./returns/strings";
import { shipmentPath, useShop } from "./shop";
import { words } from "./strings";

type Action = "cancel" | "askReturn" | "help" | "claim";

export function ParcelActions({ parcel, panel }: { parcel: Parcel; panel?: boolean }) {
  const { t } = useLang();
  const { state, actor, allowed } = useShop();
  const run = useRun();
  const [action, setAction] = useState<Action>();
  const [justRequested, setJustRequested] = useState(false);
  const [error, setError] = useState<ErrorCode>();
  const editable = isEditable(parcel);
  const pickup = allowed("requestPickup") && pickupAvailable(parcel);
  const canReturn = allowed("requestReturn") && !parcel.returnRequest &&
    ["picked_up", "out_for_delivery", "attempt_failed"].includes(parcel.status);
  const path = shipmentPath(parcel.id);
  const check = parcel.status === "returned" && inspectionFor(state, actor, parcel.id);
  const claimTopic = check && check.condition !== "sellable" &&
    (check.condition === "damaged" ? "damaged" : "lost");
  const offerClaim = claimTopic && allowed("openIssue") && !issuesFor(state, actor).some(issue =>
    issue.parcelId === parcel.id && issue.kind === "claim" && issue.topic === claimTopic && issue.status === "open");

  function request() {
    const result = run({ type: "requestPickup", parcelIds: [parcel.id] }, { success: words.requested });
    setJustRequested(result.ok);
    setError(result.ok ? undefined : result.error.code);
  }

  return (
    <Stack gap={2}>
      {parcel.status === "returned" && <ReturnInspection key={parcel.id} parcel={parcel} />}
      {error && <Notice tone="bad" title={t(errorText[error])} />}
      <Row gap={2}>
        {pickup && (
          <Button variant={panel ? "secondary" : "primary"} onClick={request}>{t(words.requestPickup)}</Button>
        )}
        {editable && (
          <Button href={pickupQrPath([parcel.id])} icon={<Icon name="scan" />}
            variant={panel || pickup ? "secondary" : "primary"}>{t(words.showQr)}</Button>
        )}
        {editable && parcel.pickupRequested && (
          <Row gap={1}><Icon name="confirmed" play={justRequested} /><Text tone="muted">{t(words.requested)}</Text></Row>
        )}
        {editable && allowed("editParcel") && <Button href={path + "/edit"} variant="quiet">{t(words.edit)}</Button>}
        {editable && allowed("cancelParcel") &&
          <Button variant="quiet" onClick={() => setAction("cancel")}>{t(words.cancel)}</Button>}
        {canReturn && <Button variant="secondary" onClick={() => setAction("askReturn")}>{t(words.askReturn)}</Button>}
        {offerClaim && <Button variant="secondary" onClick={() => setAction("claim")}>{t(inspection.claim)}</Button>}
        {allowed("openIssue") && <Button variant="quiet" onClick={() => setAction("help")}>{t(words.help)}</Button>}
      </Row>
      {action && <RequestDialog action={action} id={parcel.id} close={() => setAction(undefined)}
        claimTopic={action === "claim" && claimTopic ? claimTopic : undefined} />}
    </Stack>
  );
}

function RequestDialog({ action, id, close, claimTopic }: {
  action: Action; id: string; close: () => void; claimTopic?: Issue["topic"];
}) {
  const { t } = useLang();
  const run = useRun();
  const [kind, setKind] = useState<Issue["kind"]>(claimTopic ? "claim" : "help");
  const [topic, setTopic] = useState<Issue["topic"]>(claimTopic ?? "where_is_it");
  const [error, setError] = useState<ErrorCode>();
  const help = action === "help" || action === "claim";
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
