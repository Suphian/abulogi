"use client";

import { useState, type FormEvent } from "react";
import { ConfirmDialog, Money } from "@/components";
import { useActor, useAppState, useRun } from "@/data";
import { cashInHand, dayOf, parseShekels, remittancesFor, type MoneyEntry } from "@/domain";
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
  const [confirming, setConfirming] = useState(false);
  const [ended, setEnded] = useState(false);
  const [error, setError] = useState("");
  const { entries, totalAgorot } = cashInHand(state, day.driverId);
  const money = parseShekels(counted);
  const difference = money === null ? null : money - totalAgorot;
  const needsNote = difference !== null && difference !== 0;
  const invalid = money === null || (needsNote && !note.trim());
  const held = day.assigned.filter(p => p.status === "returning" && p.holder.kind === "driver");
  const handovers = remittancesFor(state, actor).filter(r =>
    r.day === day.run.day && r.source.kind === "driver" && r.source.userId === day.driverId);
  // Driver-only reads currently redact remittances. Show the driver's own
  // receipts no longer in hand, without guessing their finance status.
  const known = new Set([...entries.map(row => row.entry.id), ...handovers.flatMap(r => r.entryIds)]);
  const earlier = day.assigned.flatMap(parcel => parcel.entries
    .filter(e => e.kind === "payment" && e.by === day.driverId && !known.has(e.id)
      && dayOf(new Date(e.at)) === day.run.day)
    .map(entry => ({ entry, parcelId: parcel.id })));

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAttempted(true);
    if (!invalid) setConfirming(true);
  }

  function finish() {
    setConfirming(false);
    if (invalid || money === null) return;
    const result = run({ type: "endShift", countedAgorot: money, note: note.trim() || undefined });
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
            {entries.some(row => row.entry.method === "electronic") &&
              <Text tone="muted" size="small">{t(words.includesElectronic)}</Text>}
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
          <ConfirmDialog open={confirming} title={t(words.confirmShift)} confirmLabel={t(words.shift)}
            onClose={() => setConfirming(false)} onConfirm={finish}>
            <Stack>
              <Facts items={[
                { key: "count", label: t(words.counted), value: <Money agorot={money ?? 0} /> },
                { key: "difference", label: t(words.difference), value: <Money agorot={difference ?? 0} /> },
              ]} />
            </Stack>
          </ConfirmDialog>
        </>
      )}
      {(handovers.length > 0 || earlier.length > 0) && (
        <Section title={t(words.handovers)}>
          <div>
            {handovers.map(row => (
              <Line key={row.id} icon={<Icon name="wallet" />} title={t(words[row.status])}
                note={<Ltr>{formatTime(row.createdAt, lang)}</Ltr>} end={<Money agorot={row.receivedAgorot} />} />
            ))}
            {earlier.map(row => <Receipt key={row.entry.id} {...row} />)}
          </div>
          {!!earlier.length && <Text tone="muted" size="small">{t(words.unavailable)}</Text>}
        </Section>
      )}
    </Stack>
  );
}
