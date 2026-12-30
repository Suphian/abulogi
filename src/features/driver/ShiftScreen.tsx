"use client";

import { useState, type FormEvent } from "react";
import { ConfirmDialog, Money } from "@/components";
import { useActor, useAppState, useRun } from "@/data";
import { cashInHand, parseShekels, type MoneyEntry } from "@/domain";
import { driverHandovers } from "@/domain/reads";
import { driverLoad } from "@/domain/shift";
import { shiftDay } from "@/domain/week";
import { errorText, formatDay, formatTime, useLang } from "@/i18n";
import {
  Button, EmptyState, Facts, Field, Line, Ltr, MoneyInput, Notice, Row, Section, Stack, Text,
  Checkbox, DayInput, Dialog, TextArea, TextInput, Workspace,
} from "@/ui";
import { Icon } from "@/ui/icons";
import { MissingStop, useDriverDay, usePermission, type DriverDay } from "./driver";
import { words } from "./strings";
import { Scanner } from "./Scanner";
import { stopPath } from "./route";
import { loadWords as w } from "./shift/strings";

export function ShiftScreen() {
  const { t } = useLang();
  const day = useDriverDay();
  return (
    <Workspace width="reading" title={t(words.shift)} back={{ href: "/driver?view=deliveries", label: t(words.stops) }}>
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
  const [checked, setChecked] = useState<string[]>([]);
  const [scanning, setScanning] = useState(false);
  const [reason, setReason] = useState("");
  const [until, setUntil] = useState(() => shiftDay(day.run.day, 1));
  const load = driverLoad(state, actor);
  const tomorrow = shiftDay(day.run.day, 1);
  const reviewed = load.every(p => checked.includes(p.id + "/" + p.holderSince));
  const carry = load.length ? { parcelIds: load.map(p => p.id), until, reason } : undefined;
  const { entries, collectedAgorot, totalAgorot, electronicAgorot: electronic, keepAgorot, handOverAgorot,
    driverOwedAgorot, driverFees } = cashInHand(state, day.driverId);
  const money = parseShekels(counted);
  const difference = money === null ? null : money - handOverAgorot;
  const needsNote = difference !== null && difference !== 0;
  const invalid = money === null || (needsNote && !note.trim()) ||
    (!!carry && (!reviewed || !reason.trim() || until < tomorrow));
  const held = day.assigned.filter(p => p.status === "returning" && p.holder.kind === "driver");
  const handovers = driverHandovers(state, actor, day.run.day);
  const snapshot = JSON.stringify([entries.map(({ entry }) => entry.id).sort(),
    load.map(p => [p.id, p.holderSince, p.status]), day.run.day, driverFees]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAttempted(true);
    if (!invalid) setConfirming(snapshot);
  }

  function finish() {
    setConfirming(undefined);
    if (confirming !== snapshot) return setError(t(w.changed));
    if (invalid || money === null) return;
    const result = run({ type: "endShift", countedAgorot: money, note: needsNote ? note.trim() : undefined, carry });
    if (!result.ok) return setError(t(errorText[result.error.code]));
    setEnded(true);
  }

  return (
    <Stack gap={5}>
      <Row className="justify-between">
        <Text strong>{t(words.earnedToday)}</Text><Money agorot={day.earnings.todayAgorot} />
      </Row>
      {ended ? (
        <>
          <Notice tone="good" title={t(words.shiftEnded)} />
          <Button href="/driver?view=deliveries" size="large">{t(words.stops)}</Button>
        </>
      ) : (
        <>
          <Section title={t(words.receipts)}>
            {entries.length ? (
              <div>
                {entries.map(({ entry, parcel }) => <Receipt key={entry.id} entry={entry} parcelId={parcel.id} />)}
              </div>
            ) : <EmptyState title={t(words.noReceipts)} />}
            <Facts items={[
              { key: "collected", label: t(words.collected), value: <Money agorot={collectedAgorot} /> },
              ...(electronic ? [
                { key: "bank", label: t(words.electronic), value: <Money agorot={electronic} /> },
                { key: "cash", label: t(words.cash), value: <Money agorot={totalAgorot} /> },
              ] : []),
              { key: "keep", label: t(words.keep), value: <Money agorot={keepAgorot} /> },
              { key: "expected", label: t(words.expected), value: <Text strong><Money agorot={handOverAgorot} /></Text> },
              ...(driverOwedAgorot ? [{ key: "owed", label: t(words.owed), value: <Money agorot={driverOwedAgorot} /> }] : []),
            ]} />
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
              {carry ? <Section title={t(w.parcels)}>
                <Text tone="muted">{t(w.review)}</Text>
                {load.map(p => {
                  const key = p.id + "/" + p.holderSince;
                  return <Row key={key} className="justify-between">
                    <Checkbox label={t(w.check, { id: p.id })} checked={checked.includes(key)}
                      onChange={e => setChecked(e.currentTarget.checked ? [...checked, key] : checked.filter(k => k !== key))} />
                    <Button href={stopPath(p.id)} variant="quiet"><bdi>{t(p.buyer.locality)}</bdi></Button>
                  </Row>;
                })}
                <Button type="button" variant="secondary" onClick={() => { setError(""); setScanning(true); }}>
                  {t(words.camera)}
                </Button>
                {scanning && <Dialog open title={t(words.camera)} closeLabel={t(w.close)} onClose={() => setScanning(false)}>
                  <Scanner found={id => {
                    setScanning(false);
                    const p = load.find(row => row.id === id);
                    if (!p) return setError(t(w.unknown));
                    setChecked(ids => [...new Set([...ids, p.id + "/" + p.holderSince])]);
                  }} />
                </Dialog>}
                {attempted && !reviewed && <Notice tone="bad" title={t(w.unchecked)} />}
                <Field label={t(w.due)} error={attempted && until < tomorrow && t(w.date)}>
                  <DayInput required min={tomorrow} value={until} onChange={e => setUntil(e.currentTarget.value)} />
                </Field>
                <Field label={t(w.reason)} error={attempted && !reason.trim() && t(w.explain)}>
                  <TextInput required dir="auto" value={reason} onChange={e => setReason(e.currentTarget.value)} />
                </Field>
              </Section> : <Text tone="good">{t(w.clear)}</Text>}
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
                ...(carry ? [
                  { key: "load", label: t(w.parcels), value: <Ltr>{carry.parcelIds.join(", ")}</Ltr> },
                  { key: "date", label: t(w.due), value: formatDay(until, lang) },
                  { key: "reason", label: t(w.reason), value: <bdi>{reason}</bdi> },
                ] : []),
                { key: "expected", label: t(words.expected), value: <Money agorot={handOverAgorot} /> },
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
                endNote={row.driverOwedAgorot ? <>{t(row.paid ? words.settled : words.owed)} <Money agorot={row.driverOwedAgorot} /></>
                  : row.receivedAgorot !== row.expectedAgorot && <>{t(words.difference)} <Money agorot={row.receivedAgorot - row.expectedAgorot} /></>} />
            ))}
          </div>
        </Section>
      )}
    </Stack>
  );
}
