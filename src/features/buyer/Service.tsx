import { useState } from "react";
import { When } from "@/components";
import { useRun } from "@/data";
import type { BuyerView, DomainError } from "@/domain";
import { errorText, useLang } from "@/i18n";
import { Button, Dialog, Divider, Field, Notice, Stack, Text, TextArea } from "@/ui";
import { templates } from "../messages/templates";
import { words as w } from "./strings";

export function Alerts({ view }: { view: BuyerView }) {
  const { t, lang } = useLang();
  return <details className="ui-alerts">
    <summary aria-live="polite">{t(w.alerts)} <span>{view.alerts.length}</span></summary>
    <Stack gap={2}>
      <Text tone="muted" size="small">{t(view.alerts.length ? w.simulated : w.empty)}</Text>
      {view.alerts.map(({ template, values, at }, index) => <Stack gap={1} key={index}>
        <Divider /><Text size="small" tone="muted"><When at={at} /></Text>
        <Text>{templates[template](values, lang)}</Text>
      </Stack>)}
    </Stack>
  </details>;
}

export function Service({ view }: { view: BuyerView }) {
  const { t, say } = useLang();
  const run = useRun();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<DomainError>();
  return <Stack className="ui-service">
    <Text as="h2" strong size="lead">{t(w.feedback)}</Text>
    {view.complaints.map((item, index) => <Stack gap={1} key={index} role="status">
      <Text strong>{t(item.status === "open" ? w.waitingReview : w.resolved)} · <When at={item.openedAt} /></Text>
      <Text dir="auto">{item.note}</Text>
      {item.resolution && <Text dir="auto">{say(item.resolution)}</Text>}
    </Stack>)}
    {!view.complaints.some(c => c.status === "open") &&
      <Button variant="secondary" onClick={() => { setError(undefined); setOpen(true); }}>{t(w.complaint)}</Button>}
    {open && <Dialog open title={t(w.complaint)} closeLabel={t(w.close)} onClose={() => setOpen(false)}>
      <form onSubmit={event => {
        event.preventDefault();
        const note = String(new FormData(event.currentTarget).get("note"));
        const result = run({ type: "buyerComplaint", note });
        if (result.ok) setOpen(false);
        setError(result.ok ? undefined : result.error);
      }}>
        <Stack>
          <Field label={t(w.detail)} error={error && t(errorText[error.code])}>
            <TextArea required name="note" dir="auto" maxLength={600} />
          </Field>
          <Button type="submit">{t(w.complaint)}</Button>
        </Stack>
      </form>
    </Dialog>}
    <Divider />
    <Text strong>{t(w.rating)}</Text>
    <div className="ui-stars" role="group" aria-label={t(w.rating)}>
      {[1, 2, 3, 4, 5].map(n => <button key={n} type="button" aria-label={t(w.score, { n })}
        aria-pressed={view.stars === n} data-lit={n <= (view.stars ?? 0)}
        onClick={() => {
          const result = run({ type: "buyerRating", stars: n });
          setError(result.ok ? undefined : result.error);
        }}>{String.fromCharCode(9733)}</button>)}
    </div>
    {view.stars && <Text role="status">{t(w.thanks)} · {t(w.score, { n: view.stars })}</Text>}
    {!open && error && <Notice tone="bad" title={t(errorText[error.code])} />}
  </Stack>;
}
