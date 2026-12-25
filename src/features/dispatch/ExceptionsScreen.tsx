"use client";

import { Suspense } from "react";
import { useParcelOptions } from "@/components";
import { type ExceptionItem } from "@/domain";
import { driverUpdateKind, failureOwner, failureReason, formatDay, formatRelative, holdReason, issueTopic, runTiming } from "@/i18n";
import { Button, EmptyState, GroupedList, Ltr, Skeleton, Text, Workspace } from "@/ui";
import { actions, useParcelAction, visibleActions, type Action } from "./ParcelActions";
import { useListPanel } from "./ListPanel";
import { dispatchLine, Failure, useDispatch } from "./shared";
import { s } from "./strings";

export function ExceptionsScreen() {
  return <Suspense fallback={<Skeleton />}><Problems /></Suspense>;
}

export function problem(item: ExceptionItem) {
  const { parcel, issue, kind } = item;
  const last = parcel.attempts.at(-1);
  const update = parcel.history.findLast(e => e.update)?.update;
  const reply = parcel.buyerReply;
  const blocked = update?.kind === "checkpoint" || update?.kind === "road_closed";
  const reason = kind === "issue" && issue ? issueTopic[issue.topic]
    : kind === "hold" && parcel.hold ? holdReason[parcel.hold.reason]
    : kind === "return_requested" ? s.returnRequested
    : kind === "reschedule" ? s.reschedule
    : kind === "failed" && last ? failureReason[last.reason]
    : blocked ? driverUpdateKind[update.kind] : runTiming.late;
  const owner = kind === "failed" && last ? failureOwner[last.owner] : failureOwner.dispatch;
  const detail = kind === "issue" ? issue?.note : kind === "failed" ? last?.note
    : kind === "return_requested" ? parcel.returnRequest?.reason : kind === "hold" ? parcel.hold?.note : undefined;
  const preferred = kind === "reschedule" && reply.state === "reschedule_requested" ? reply.preferredDay : null;
  const action: Action = kind === "issue" ? "resolveIssue" : kind === "return_requested" ? "startReturn"
    : parcel.hold ? "liftHold" : parcel.status === "attempt_failed" ? parcel.retryUsed ? "startReturn" : "scheduleRetry"
    : blocked ? "placeHold" : !parcel.assignee ? "assignParcels" : "changeWindow";
  return { reason, owner, action, detail, preferred };
}

function Problems() {
  const { state, t, lang, now, allowed } = useDispatch();
  const { side, interaction, exceptions } = useListPanel();
  const { open, dialog, error } = useParcelAction();
  const options = useParcelOptions();
  const lines = [...exceptions].sort((a, b) => Date.parse(a.since) - Date.parse(b.since)).map(item => {
    const p = item.parcel;
    const { reason, owner, detail, preferred, action } = problem(item);
    const paused = !!state.areas.find(area => area.id === p.buyer.areaId)?.paused;
    const available = visibleActions(p, allowed, paused);
    const resume = paused && action === "liftHold" && p.hold?.reason === "area_paused";
    const next = action === "resolveIssue" || available.includes(action) ? action : available[0];
    const line = dispatchLine(p, {
      ...options, ...interaction(p.id),
      action: resume ? <Button variant="secondary" href="/dispatch?panel=areas">{t(s.areas)}</Button>
        : next && allowed(next) ? <Button variant="secondary" onClick={() => open(p, next, item.issue)}>{t(actions[next])}</Button> : null,
    });
    return {
      ...line, key: [p.id, item.kind, item.issue?.id].join("-"),
      title: <span className="flex flex-col gap-1 py-1">
        <span>{t(reason)}{preferred && " · " + formatDay(preferred, lang)}</span>
        <Text tone="muted" size="small">{t(owner)} · {formatRelative(item.since, now, lang, "short")}</Text>
        {detail && <Text size="small"><bdi>{detail}</bdi></Text>}
        <span className="lg:hidden"><Ltr>{p.id}</Ltr></span>
        <span className="sr-only">{line.title}</span>
      </span>,
      note: line.note,
    };
  });
  return (
    <Workspace title={t(s.problems)} side={side}>
      <Failure error={error} />
      <GroupedList label={t(s.problems)} groups={lines.length ? [{
        key: "exceptions", title: t(s.problems), count: lines.length, lines,
      }] : []} empty={<EmptyState title={t(s.clear)} action={<Button href="/dispatch" variant="secondary">{t(s.today)}</Button>} />} />
      {dialog}
    </Workspace>
  );
}
