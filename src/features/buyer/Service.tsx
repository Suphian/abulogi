import { useEffect, useRef, useState } from "react";
import { PhoneLink, When } from "@/components";
import { useRun } from "@/data";
import type { BuyerView, DomainError } from "@/domain";
import { errorText, useLang } from "@/i18n";
import { Button, Dialog, Divider, Field, Notice, Row, Stack, Text, TextArea } from "@/ui";
import { MessageText } from "../messages/MessageText";
import { BuyerChat } from "../messages/Chat";
import { words as w } from "./strings";

export function Alerts({ view }: { view: BuyerView }) {
  const { t, lang } = useLang();
  const list = useRef<HTMLDetailsElement>(null);
  const previous = useRef(view.alerts.length);
  useEffect(() => {
    if (list.current && view.alerts.length > previous.current) list.current.open = true;
    previous.current = view.alerts.length;
  }, [view.alerts.length]);
  return <details ref={list} className="ui-alerts">
    <summary aria-live="polite">{t(w.alerts)} <span>{view.alerts.length}</span></summary>
    <Stack gap={2}>
      <Text tone="muted" size="small">{t(view.alerts.length ? w.simulated : w.empty)}</Text>
      {view.alerts.map((alert, index) => <Stack gap={1} key={view.alerts.length - index}
        aria-live={index === 0 ? "polite" : undefined}>
        <Divider /><Text size="small" tone="muted"><When at={alert.at} /></Text>
        <Text><MessageText message={alert} language={lang} /></Text>
      </Stack>)}
    </Stack>
  </details>;
}

function Requests({ items, complaint = false }: { items: BuyerView["support"]; complaint?: boolean }) {
  const { t, say } = useLang();
  const run = useRun();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<DomainError>();
  const title = t(complaint ? w.complaint : items.length ? w.followUp : w.message);
  return <Stack gap={2}>
    {items.map((item, index) => <Stack gap={1} key={items.length - index} role="status">
      <Text strong>{t(complaint ? w.complaintTitle : w.questionTitle)} · <When at={item.openedAt} /></Text>
      <Text dir="auto">{item.note}</Text>
      {item.status === "open" ? <Text tone="muted">{t(w.waitingReview)}</Text> : <>
        <Text strong>{t(w.resolved)}{item.resolvedAt && <> · <When at={item.resolvedAt} /></>}</Text>
        {item.resolution && <Text dir="auto">{say(item.resolution)}</Text>}
      </>}
    </Stack>)}
    {!items.some(c => c.status === "open") &&
      <Button variant="secondary" onClick={() => { setError(undefined); setOpen(true); }}>{title}</Button>}
    {open && <Dialog open title={title} closeLabel={t(w.close)} onClose={() => setOpen(false)}>
      <form noValidate onChange={() => setError(undefined)} onSubmit={event => {
        event.preventDefault();
        const note = String(new FormData(event.currentTarget).get("note") ?? "");
        const result = run({ type: complaint ? "buyerComplaint" : "buyerSupport", note });
        if (result.ok) setOpen(false);
        setError(result.ok ? undefined : result.error);
      }}>
        <Stack>
          {error && !error.field && <Notice tone="bad" title={t(errorText[error.code])} />}
          <Field label={t(complaint ? w.detail : w.messageLabel)} error={error?.field === "note" && t(errorText[error.code])}>
            <TextArea required name="note" dir="auto" maxLength={600} />
          </Field>
          <Button type="submit">{t(complaint ? w.complaint : w.send)}</Button>
        </Stack>
      </form>
    </Dialog>}
  </Stack>;
}

export function Service({ view }: { view: BuyerView }) {
  const { t } = useLang();
  const run = useRun();
  const [error, setError] = useState<DomainError>();
  const asked = view.support.length + view.complaints.length > 0;
  return <details className="ui-alerts" open={asked}>
    <summary>{t(w.feedback)}</summary>
    <Stack>
      <Row className="justify-between">
        <Text tone="muted">{t(w.support)}</Text>
        <PhoneLink phone={view.supportPhone} />
      </Row>
      <BuyerChat />
      <Requests items={view.support} />
      <Requests items={view.complaints} complaint />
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
      {error && <Notice tone="bad" title={t(errorText[error.code])} />}
    </Stack>
  </details>;
}
