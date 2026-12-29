"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { useRun } from "@/data";
import { isEditable, issuesFor, type ErrorCode, type Issue, type Parcel } from "@/domain";
import { inspectionFor } from "@/domain/merchantHistory";
import { errorText, issueTopic, useLang } from "@/i18n";
import { Button, Dialog, Field, IconButton, Ltr, Menu, Notice, Row, Select, Stack, Text, TextArea } from "@/ui";
import { Icon } from "@/ui/icons";
import { pickupQrPath } from "./pickupQr";
import { ReturnInspection } from "./returns/ReturnInspection";
import { inspection } from "./returns/strings";
import { shipmentPath, useShop } from "./shop";
import { words } from "./strings";

type Action = "cancel" | "askReturn" | "help" | "claim";

export function ParcelActions({ parcel, panel, compact }: { parcel: Parcel; panel?: boolean; compact?: boolean }) {
  const router = useRouter();
  const { t } = useLang();
  const { allowed } = useShop();
  const [action, setAction] = useState<Action>();
  const editable = isEditable(parcel);
  const canEdit = editable && allowed("editParcel");
  const canCancel = editable && allowed("cancelParcel");
  const canReturn = allowed("requestReturn") && !parcel.returnRequest &&
    ["picked_up", "out_for_delivery", "attempt_failed"].includes(parcel.status);
  const path = shipmentPath(parcel.id);
  const qr = editable && (compact && parcel.status !== "confirmed" ?
    <IconButton href={pickupQrPath([parcel.id])} icon={<Icon name="scan" />} label={t(words.showQr)} /> :
    <Button href={pickupQrPath([parcel.id])} icon={<Icon name="scan" />} variant={panel ? "secondary" : "primary"}>
      {t(words.showQr)}
    </Button>
  );
  const dialog = action && <RequestDialog action={action} id={parcel.id} close={() => setAction(undefined)} />;

  if (compact) {
    const items = [
      ...(canEdit ? [{ key: "edit", title: t(words.editParcel), onChoose: () => router.push(path + "/edit") }] : []),
      ...(canReturn ? [{ key: "return", title: t(words.askReturn), onChoose: () => setAction("askReturn") }] : []),
      ...(allowed("openIssue") ? [{ key: "help", title: t(words.help), onChoose: () => setAction("help") }] : []),
      ...(canCancel ? [{ key: "cancel", title: t(words.cancel), danger: true, onChoose: () => setAction("cancel") }] : []),
    ];
    return <Row gap={1}>
      {qr}
      {items.length > 0 && <Menu label={t(words.parcelActions)} trigger={<Icon name="more" />} items={items} />}
      {dialog}
    </Row>;
  }

  return (
    <Stack gap={2}>
      {parcel.status === "returned" && <ReturnedActions parcel={parcel} />}
      <Row gap={2}>
        {qr}
        {canEdit && <Button href={path + "/edit"} variant="quiet">{t(words.edit)}</Button>}
        {canCancel && <Button variant="quiet" onClick={() => setAction("cancel")}>{t(words.cancel)}</Button>}
        {canReturn && <Button variant="secondary" onClick={() => setAction("askReturn")}>{t(words.askReturn)}</Button>}
        {allowed("openIssue") && <Button variant="quiet" onClick={() => setAction("help")}>{t(words.help)}</Button>}
      </Row>
      {dialog}
    </Stack>
  );
}

export function ReturnedActions({ parcel }: { parcel: Parcel }) {
  const { t } = useLang();
  const { state, actor, allowed } = useShop();
  const [claim, setClaim] = useState(false);
  const check = inspectionFor(state, actor, parcel.id);
  const topic = check && check.condition !== "sellable" && (check.condition === "damaged" ? "damaged" : "lost");
  const offer = topic && allowed("openIssue") && !issuesFor(state, actor).some(issue =>
    issue.parcelId === parcel.id && issue.kind === "claim" && issue.topic === topic && issue.status === "open");
  return <>
    <ReturnInspection parcel={parcel} />
    {offer && <Button variant="secondary" onClick={() => setClaim(true)}>{t(inspection.claim)}</Button>}
    {claim && topic && <RequestDialog action="claim" id={parcel.id} close={() => setClaim(false)} claimTopic={topic} />}
  </>;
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
