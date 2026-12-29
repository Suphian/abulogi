"use client";

import { useState, type FormEvent } from "react";
import { type Command, type HoldReason, type Issue, type Parcel } from "@/domain";
import { holdReason, issueTopic, useLang, useStoredField } from "@/i18n";
import {
  Button, Checkbox, DayInput, Dialog, Field, Ltr, Row, Select, Stack, Text, TextArea, TimeInput,
} from "@/ui";
import { Assignment, HubScan } from "./Assignment";
import { assignmentTarget, checkInTarget, shiftDay } from "./model";
import { Failure, useDispatch, useSave } from "./shared";
import { s } from "./strings";
import { b } from "./briefing/strings";

export const actions = {
  confirmParcel: s.confirm, changeWindow: s.change, scheduleRetry: s.retry, assignParcels: s.assign,
  placeHold: s.hold, liftHold: s.lift, logContact: s.call, startReturn: s.startReturn,
  resolveIssue: s.resolve, openIssue: s.openIssue, arriveAtHub: s.arrived,
};
export type Action = keyof typeof actions;

export function visibleActions(p: Parcel, allowed: (type: Command["type"]) => boolean, paused: boolean) {
  const result: Action[] = [];
  if (p.status === "submitted") result.push("confirmParcel");
  if (["confirmed", "picked_up", "out_for_delivery"].includes(p.status)) result.push("changeWindow");
  if (assignmentTarget(p)) result.push("assignParcels");
  if (checkInTarget(p)) result.push("arriveAtHub");
  if (p.status === "attempt_failed" && !p.retryUsed && !p.hold) result.push("scheduleRetry");
  if (p.hold) {
    if (p.hold.reason !== "area_paused" || !paused) result.push("liftHold");
  } else if (!["returned", "cancelled", "delivered"].includes(p.status)) result.push("placeHold");
  result.push("logContact");
  if (["picked_up", "out_for_delivery", "attempt_failed"].includes(p.status)) result.push("startReturn");
  result.push("openIssue");
  return result.filter(allowed);
}

export function useParcelAction() {
  const [form, setForm] = useState<{ parcel: Parcel; action: Action; issue?: Issue }>();
  const { save, error } = useSave();
  function open(parcel: Parcel, action: Action, issue?: Issue) {
    if (action === "liftHold") save({ type: action, parcelId: parcel.id });
    else setForm({ parcel, action, issue });
  }
  const dialog = form && <ParcelForm {...form} onClose={() => setForm(undefined)} />;
  return { open, dialog, error };
}

export function WindowFields({ parcel, retry, error }: { parcel?: Parcel; retry?: boolean; error?: string }) {
  const { today, t } = useDispatch();
  const reply = parcel?.buyerReply;
  const day = reply?.state === "reschedule_requested" ? reply.preferredDay :
    retry || !parcel?.window ? shiftDay(today, 1) : parcel.window.day;
  return (
    <>
      <Field label={t(s.day)} error={error}>
        <DayInput required name="day" defaultValue={day} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label={t(s.from)}>
          <TimeInput required name="from" defaultValue={parcel?.window?.from ?? "10:00"} />
        </Field>
        <Field label={t(s.to)}>
          <TimeInput required name="to" defaultValue={parcel?.window?.to ?? "14:00"} />
        </Field>
      </div>
      {retry && <Checkbox name="agreed" label={t(s.agreed)} />}
    </>
  );
}

const reasons: HoldReason[] = ["check_order", "road_closed", "buyer_refused", "other"];

function ParcelForm({ parcel, action, issue, onClose }: {
  parcel: Parcel; action: Action; issue?: Issue; onClose(): void;
}) {
  const { t, say } = useLang();
  const { input: noteInput, raw: note } = useStoredField(action === "startReturn" ? parcel.returnRequest?.reason : undefined);
  const { save, error, reset } = useSave(onClose);
  const parcelId = parcel.id;
  if (action === "assignParcels") return <Assignment parcels={[parcel]} onClose={onClose} />;
  if (action === "arriveAtHub") return <HubScan ids={[parcelId]} onClose={onClose} />;
  const hasWindow = action === "confirmParcel" || action === "changeWindow" || action === "scheduleRetry";
  const noteLabel = action === "startReturn" ? s.reason : action === "resolveIssue" ? s.resolution : s.note;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const value = (key: string) => String(data.get(key) ?? "").trim();
    const window = { day: value("day"), from: value("from"), to: value("to") };
    switch (action) {
      case "confirmParcel": case "changeWindow": return save({ type: action, parcelId, window });
      case "scheduleRetry": return save({ type: action, parcelId, window, buyerAgreed: data.has("agreed") });
      case "placeHold": return save({ type: action, parcelId, reason: value("reason") as HoldReason, note });
      case "logContact": return save({ type: action, parcelId, who: value("who") === "shop" ? "shop" : "buyer", note });
      case "startReturn": return save({ type: action, parcelId, reason: note });
      case "openIssue": return save({ type: action, parcelId, kind: "claim", topic: value("topic") as Issue["topic"], note });
      case "resolveIssue": if (issue) save({ type: action, issueId: issue.id, resolution: note });
    }
  }
  return (
    <Dialog open title={t(actions[action])} closeLabel={t(s.close)} onClose={onClose}>
      <form onSubmit={submit} onChange={reset}>
        <Stack>
          <Row><Ltr>{parcelId}</Ltr><bdi>{say(parcel.contents)}</bdi></Row>
          {issue && <Text><bdi>{say(issue.note)}</bdi></Text>}
          {hasWindow && <WindowFields parcel={parcel} retry={action === "scheduleRetry"} />}
          {hasWindow && action !== "confirmParcel" && <Text tone="muted" size="small">{t(b.notify)}</Text>}
          {action === "logContact" && (
            <Field label={t(s.who)}>
              <Select name="who" options={[{ value: "buyer", label: t(s.buyer) }, { value: "shop", label: t(s.shop) }]} />
            </Field>
          )}
          {action === "placeHold" && (
            <Field label={t(s.reason)}>
              <Select name="reason" options={reasons.map(value => ({ value, label: t(holdReason[value]) }))} />
            </Field>
          )}
          {action === "openIssue" && (
            <Field label={t(s.topic)}>
              <Select name="topic" options={Object.entries(issueTopic).map(([value, title]) => ({ value, label: t(title) }))} />
            </Field>
          )}
          {!hasWindow && (
            <Field label={t(noteLabel)} optional={action === "placeHold" ? t(s.optional) : undefined}>
              <TextArea name="note" required={action !== "placeHold"} dir="auto" {...noteInput} />
            </Field>
          )}
          {(action === "startReturn" || action === "resolveIssue") && <Text tone="muted">{t(s.irreversible)}</Text>}
          <Failure error={error} />
          <Button type="submit">{t(hasWindow ? s.saveWindow : actions[action])}</Button>
        </Stack>
      </form>
    </Dialog>
  );
}
