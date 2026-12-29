import { useState, type FormEvent } from "react";
import { Disclosure } from "@/components";
import { useActor, useAppState, useNow, useRun } from "@/data";
import { can, dayOf, type BuyerView, type DomainError } from "@/domain";
import { errorText, formatDay, useLang, useStoredField } from "@/i18n";
import { Button, DayInput, Dialog, Field, Notice, Row, Stack, Text, TextArea } from "@/ui";
import { useDesktop } from "@/ui/frame";
import { Icon } from "@/ui/icons";
import { words } from "./strings";

type Form = "directions" | "reschedule" | "refuse";

export function Replies({ view }: { view: BuyerView }) {
  const desktop = useDesktop();
  const { t, lang, say } = useLang();
  const state = useAppState();
  const actor = useActor();
  const run = useRun();
  const [form, setForm] = useState<Form>();
  const [error, setError] = useState<DomainError>();
  const [justConfirmed, setJustConfirmed] = useState(false);
  const { reply } = view;
  const requested = reply.state === "reschedule_requested";
  const confirmed = reply.state === "confirmed";
  const refused = reply.state === "refused";
  const options = <>
    <div className="grid gap-2 min-[390px]:grid-cols-2">
      {can(state, actor, "buyerDirections") && (
        <Button variant="secondary" onClick={() => setForm("directions")}>{t(words.directions)}</Button>
      )}
      {can(state, actor, "buyerReschedule") && (
        <Button variant="secondary" onClick={() => setForm("reschedule")}>{t(words.reschedule)}</Button>
      )}
    </div>
    {can(state, actor, "buyerRefuse") && (
      <Button variant="quiet" onClick={() => setForm("refuse")}>{t(words.refuse)}</Button>
    )}
  </>;

  function confirm() {
    const result = run({ type: "buyerConfirm" });
    setError(result.ok ? undefined : result.error);
    setJustConfirmed(result.ok);
  }

  return (
    <Stack gap={2}>
      {confirmed && (
        <Row gap={2} role="status">
          <Icon name="confirmed" play={justConfirmed} />
          <Text strong>{t(words.confirmed)}</Text>
        </Row>
      )}
      {requested && (
        <Stack gap={1} role="status">
          <Text strong>{t(words.requested, { day: formatDay(reply.preferredDay, lang) })}</Text>
          {reply.note && <Text tone="muted"><bdi>{say(reply.note)}</bdi></Text>}
        </Stack>
      )}
      {refused && (
        <Stack gap={1} role="status">
          <Text strong>{t(words.refused)}</Text>
          <Text tone="muted"><bdi>{say(reply.reason)}</bdi></Text>
        </Stack>
      )}
      {error && <Notice tone="bad" title={t(errorText[error.code])} />}
      {!view.canReply ? !refused && (
        <Text tone="muted">{t(view.status === "submitted" ? words.waiting : words.closed)}</Text>
      ) : (
        <>
          {!confirmed && can(state, actor, "buyerConfirm") && (
            <Button full size="large" variant={form ? "secondary" : "primary"} onClick={confirm}>
              {t(requested ? words.keepTime : words.confirm)}
            </Button>
          )}
          {desktop ? options : <Disclosure title={t(words.options)}>{options}</Disclosure>}
          {form && <ReplyForm form={form} view={view} close={() => setForm(undefined)} />}
        </>
      )}
    </Stack>
  );
}

function ReplyForm({ form, view, close }: { form: Form; view: BuyerView; close: () => void }) {
  const { t } = useLang();
  const run = useRun();
  const today = dayOf(useNow());
  const [error, setError] = useState<DomainError>();
  const prior = view.reply.state === "reschedule_requested" ? view.reply : null;
  const landmark = useStoredField(view.landmark);
  const note = useStoredField(prior?.note);
  const directions = form === "directions";
  const refuse = form === "refuse";

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const field = (name: string) => String(data.get(name) ?? "").trim();
    const result = directions
      ? run({ type: "buyerDirections", landmark: landmark.raw }, { success: words.changed })
      : refuse ? run({ type: "buyerRefuse", reason: field("reason") })
      : run({ type: "buyerReschedule", preferredDay: field("day"), note: note.raw || undefined });
    if (result.ok) close();
    else setError(result.error);
  }

  return (
    <Dialog open title={t(words[form])} onClose={close} closeLabel={t(words.close)}>
      <form noValidate onSubmit={submit} onChange={() => setError(undefined)}>
        <Stack>
          {error && !error.field && <Notice tone="bad" title={t(errorText[error.code])} />}
          {directions ? (
            <Field label={t(words.landmark)} error={error?.field === "landmark" && t(words.needLandmark)}>
              <TextArea name="landmark" dir="auto" rows={2} required {...landmark.input} />
            </Field>
          ) : refuse ? (
            <>
              <Field label={t(words.reason)} error={error?.field === "reason" && t(words.needReason)}>
                <TextArea name="reason" dir="auto" rows={2} required />
              </Field>
              <Text tone="muted">{t(words.final)}</Text>
            </>
          ) : (
            <>
              <Field label={t(words.day)} hint={t(words.rescheduleHint)}
                error={error?.field === "preferredDay" && t(error.code === "wrong_status" ? words.pastDay : words.needDay)}>
                <DayInput name="day" min={today} defaultValue={prior?.preferredDay} required />
              </Field>
              <Field label={t(words.note)} optional={t(words.optional)}>
                <TextArea name="note" dir="auto" rows={2} {...note.input} />
              </Field>
            </>
          )}
          <Row className="justify-end">
            <Button variant="secondary" onClick={close}>{t(words.cancel)}</Button>
            <Button type="submit" variant={refuse ? "danger" : "primary"}>
              {t(refuse ? words.confirmRefusal : directions ? words.save : words.request)}
            </Button>
          </Row>
        </Stack>
      </form>
    </Dialog>
  );
}
