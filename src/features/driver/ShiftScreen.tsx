"use client";

import { useState, type FormEvent } from "react";
import { ConfirmDialog, Money } from "@/components";
import { useActor, useAppState, useRun } from "@/data";
import { cashInHand, parseShekels, type MoneyEntry } from "@/domain";
import { driverHandovers } from "@/domain/reads";
import { errorText, formatTime, useLang } from "@/i18n";
import {
  Button, EmptyState, Facts, Field, Line, Ltr, MoneyInput, Notice, Row, Section, Stack, Text,
  TextArea, Workspace,
} from "@/ui";
import { Icon } from "@/ui/icons";
import { MissingStop, useDriverDay, usePermission, type DriverDay } from "./driver";
import { words } from "./strings";

export function ShiftScreen() {
  const { t } = useLang();
  const day = useDriverDay();
  return (
    <Workspace width="reading" title={t(words.shift)} back={{ href: "/driver", label: t(words.stops) }}>
      {day ? <Shift day={day} /> : <MissingStop />}
    </Workspace>
  );
}

function Receipt({ entry, parcelId }: { entry: MoneyEntry; parcelId: string }) {
  const { t } = useLang();
  return (
    <Line icon={<Icon name="receipt" />} title={<Ltr>{entry.number}</Ltr>} note={<Ltr>{parcelId}</Ltr>}
      end={<Money agorot={entry.amountAgorot} />} endNote={t(words[entry.method])} />
  );
}

function Shift({ day }: { day: DriverDay }) {
  const { t, lang } = useLang();
  const actor = useActor();
  const state = useAppState();
  const allowed = usePermission();
  const run = useRun();
  const [counted, setCounted] = useState("");
  const [note, setNote] = useState("");
  const [attempted, setAttempted] = useState(false);
  const [confirming, setConfirming] = useState<string>();
  const [ended, setEnded] = useState(false);
  const [error, setError] = useState("");
  const { entries, totalAgorot } = cashInHand(state, day.driverId);
  const money = parseShekels(counted);
  const difference = money === null ? null : money - totalAgorot;
  const needsNote = difference !== null && difference !== 0;
  const invalid = money === null || (needsNote && !note.trim());
  const held = day.assigned.filter(p => p.status === "returning" && p.holder.kind === "driver");
  const handovers = driverHandovers(state, actor, day.run.day);
  const electronic = entries.reduce((sum, { entry }) =>
    entry.method === "electronic" ? sum + entry.amountAgorot : sum, 0);
  const receiptIds = JSON.stringify(entries.map(({ entry }) => entry.id).sort());

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAttempted(true);
    if (!invalid) setConfirming(receiptIds);
  }

  function finish() {
    setConfirming(undefined);
    if (confirming !== receiptIds) return setError(t(words.receiptsChanged));
    if (invalid || money === null) return;
    const result = run({ type: "endShift", countedAgorot: money, note: needsNote ? note.trim() : undefined });
    if (!result.ok) return setError(t(errorText[result.error.code]));
    setEnded(true);
  }

  return (
    <Stack gap={5}>
      {ended ? (
        <>
          <Notice tone="good" title={t(words.shiftEnded)} />
          <Button href="/driver" size="large">{t(words.stops)}</Button>
        </>
      ) : (
        <>
          <Section title={t(words.receipts)}>
            {entries.length ? (
              <div>
                {entries.map(({ entry, parcel }) => <Receipt key={entry.id} entry={entry} parcelId={parcel.id} />)}
              </div>
            ) : <EmptyState title={t(words.noReceipts)} />}
            <Row className="justify-between">
              <Text strong>{t(words.expected)}</Text>
              <Text size="title" strong><Money agorot={totalAgorot} /></Text>
            </Row>
            {electronic > 0 && <>
              <Row className="justify-between">
                <Text>{t(words.electronic)}</Text>
                <Money agorot={electronic} />
              </Row>
              <Text tone="muted" size="small">{t(words.electronicApart)}</Text>
            </>}
          </Section>
          <form noValidate onSubmit={submit}>
            <Stack>
              <Field label={t(words.counted)} error={(attempted || counted) && money === null && t(errorText.bad_amount)}>
                <MoneyInput required value={counted} onChange={e => {
                  setCounted(e.currentTarget.value);
                  setError("");
                }} />
              </Field>
              {difference !== null && (
                <Row className="justify-between" role="status">
                  {t(words.difference)}
                  <Text tone={needsNote ? "warn" : "good"} strong><Money agorot={difference} /></Text>
                </Row>
              )}
              {needsNote && (
                <Field label={t(words.note)} error={attempted && !note.trim() && t(words.explain)}>
                  <TextArea required dir="auto" value={note} onChange={e => setNote(e.currentTarget.value)} />
                </Field>
              )}
              <Stack gap={2}>
                <Row className="justify-between"><Text tone="muted">{t(words.open)}</Text>{day.run.left}</Row>
                <Row className="justify-between"><Text tone="muted">{t(words.held)}</Text>{held.length}</Row>
              </Stack>
              {error && <Notice tone="bad" title={error} />}
              {allowed("endShift") && <Button full type="submit" size="large">{t(words.shift)}</Button>}
            </Stack>
          </form>
          {confirming !== undefined && <ConfirmDialog open title={t(words.confirmShift)} confirmLabel={t(words.shift)}
            onClose={() => setConfirming(undefined)} onConfirm={finish}>
            <Stack>
              <Facts items={[
                { key: "expected", label: t(words.expected), value: <Money agorot={totalAgorot} /> },
                { key: "count", label: t(words.counted), value: <Money agorot={money ?? 0} /> },
                { key: "difference", label: t(words.difference), value: <Money agorot={difference ?? 0} /> },
                ...(needsNote ? [{ key: "note", label: t(words.note), value: <bdi>{note}</bdi> }] : []),
                ...(electronic ? [{ key: "electronic", label: t(words.electronic), value: <Money agorot={electronic} /> }] : []),
              ]} />
            </Stack>
          </ConfirmDialog>}
        </>
      )}
      {handovers.length > 0 && (
        <Section title={t(words.handovers)}>
          <div>
            {handovers.map(row => (
              <Line key={row.id} icon={<Icon name="wallet" />} title={t(words[row.status])}
                note={<>{row.method && t(words[row.method])} <Ltr>{formatTime(row.createdAt, lang)}</Ltr></>}
                end={<Money agorot={row.receivedAgorot} />}
                endNote={row.receivedAgorot !== row.expectedAgorot &&
                  <>{t(words.difference)} <Money agorot={row.receivedAgorot - row.expectedAgorot} /></>} />
            ))}
          </div>
        </Section>
      )}
    </Stack>
  );
}
