"use client";

import { useState } from "react";
import { useActor, useRun } from "@/data";
import { parcelFor, type DriverUpdate, type DriverUpdateKind, type Parcel } from "@/domain";
import { errorText, useLang } from "@/i18n";
import { Button, Chips, Dialog, Notice, Row, Stack, Text } from "@/ui";
import { Icon } from "@/ui/icons";
import { usePermission } from "./driver";
import { canUpdate } from "./route";
import { updates, words } from "./strings";

const quick = ["on_my_way", "running_late", "checkpoint", "road_closed"] as const;

export function Updates({ parcels, route = false }: { parcels: Parcel[]; route?: boolean }) {
  const { t, say } = useLang();
  const allowed = usePermission();
  const actor = useActor();
  const run = useRun();
  const [open, setOpen] = useState(false);
  const [late, setLate] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");
  const stops = parcels.filter(canUpdate);
  if (!allowed("sendDriverUpdate") || !stops.length) return null;

  function close() {
    setOpen(false);
    setLate(false);
    setError("");
  }

  function send(update: DriverUpdate) {
    const result = run({ type: "sendDriverUpdate", parcelIds: stops.map(p => p.id), update });
    if (!result.ok) return setError(t(errorText[result.error.code]));
    // Repeated taps within two minutes are ignored per parcel by the domain.
    const sent = stops.filter(p => {
      const after = parcelFor(result.value, actor, p.id);
      return after && after.history.at(-1)?.id !== p.history.at(-1)?.id;
    });
    setFeedback(!sent.length ? t(words.sentAlready) : sent.length === 1
      ? t(words.sentOne, { name: say(sent[0].buyer.name) }) : t(words.sentMany, { n: sent.length }));
    close();
  }

  function choose(kind: DriverUpdateKind) {
    setFeedback("");
    setError("");
    if (kind === "running_late") {
      setLate(true);
      setOpen(true);
    } else send({ kind });
  }

  const latest = stops[0].history.findLast(event => event.update)?.update;
  return (
    <Stack gap={0}>
      <Row gap={2} className="justify-between">
        <Button variant={route ? "quiet" : "secondary"} icon={<Icon name="message" />}
          onClick={() => { setFeedback(""); setOpen(true); }}>
          {t(words.send)}
        </Button>
        {route && <Text tone="muted" size="small">{t(words.routeMessages)}</Text>}
      </Row>
      {route && (
        <Chips<DriverUpdateKind | ""> label={t(words.everyone)}
          value={latest?.kind ?? ""} onChange={value => { if (value) choose(value); }}
          options={quick.map(value => ({ value, label: t(updates[value]) }))} />
      )}
      {feedback && <Text role="status" tone="good" size="small">{feedback}</Text>}
      {!open && error && <Notice tone="bad" title={error} />}
      <Dialog open={open} onClose={close} closeLabel={t(words.close)}
        title={t(late ? updates.running_late : words.send)}>
        <Stack gap={3}>
          <Text>{route ? t(words.everyone) : t(words.recipient, { name: say(stops[0].buyer.name) })}</Text>
          {late ? (
            <div className="grid grid-cols-3 gap-2">
              {[15, 30, 60].map(minutesLate => (
                <Button key={minutesLate} variant="secondary" size="large"
                  onClick={() => send({ kind: "running_late", minutesLate })}>
                  {t(words.minutes, { n: minutesLate })}
                </Button>
              ))}
            </div>
          ) : (
            <Stack gap={2}>
              {(Object.keys(updates) as DriverUpdateKind[]).map(kind => (
                <Button key={kind} size="large" variant="secondary" onClick={() => choose(kind)}>
                  {t(updates[kind])}
                </Button>
              ))}
            </Stack>
          )}
          {error && <Notice tone="bad" title={error} />}
          <Text tone="muted" size="small">{t(words.simulated)}</Text>
        </Stack>
      </Dialog>
    </Stack>
  );
}
