"use client";

import { useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { PackagePhoto } from "@/components/PackagePhoto";
import { useRun } from "@/data";
import { nextStep, type FailureOwner, type FailureReason, type Parcel } from "@/domain";
import { errorText, failureOwner, failureReason, useLang } from "@/i18n";
import { Button, Dialog, Field, Notice, Select, Stack, TextArea } from "@/ui";
import { usePermission } from "./driver";
import { words } from "./strings";

export function Failure({ parcel, onSaved }: { parcel: Parcel; onSaved?: () => void }) {
  const { t } = useLang();
  const allowed = usePermission();
  const run = useRun();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  if (!allowed("reportFailure") || nextStep(parcel) !== "deliver") return null;

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    event.stopPropagation();
    const data = new FormData(event.currentTarget);
    const result = run({
      type: "reportFailure", parcelId: parcel.id, reason: data.get("reason") as FailureReason,
      owner: data.get("owner") as FailureOwner, note: String(data.get("note")).trim() || undefined,
    }, { success: words.failed });
    if (!result.ok) return setError(t(errorText[result.error.code]));
    setOpen(false);
    onSaved?.();
  }

  const blank = { value: "", label: t(words.choose), disabled: true };
  return (
    <>
      <Button variant="secondary" full size="large" onClick={() => setOpen(true)}>{t(words.fail)}</Button>
      {open && createPortal(
        <Dialog open title={t(words.fail)} closeLabel={t(words.close)}
          onClose={() => { setOpen(false); setError(""); }}>
          <form onSubmit={save}>
            <Stack>
              <Field label={t(words.reason)}>
                <Select name="reason" required defaultValue="" options={[blank,
                  ...Object.entries(failureReason).map(([value, label]) => ({ value, label: t(label) })),
                ]} />
              </Field>
              <Field label={t(words.owner)}>
                <Select name="owner" required defaultValue="" options={[blank,
                  ...Object.entries(failureOwner).map(([value, label]) => ({ value, label: t(label) })),
                ]} />
              </Field>
              <Field label={t(words.note)}><TextArea name="note" dir="auto" /></Field>
              <PackagePhoto parcel={parcel} driver stage="problem" />
              {error && <Notice tone="bad" title={error} />}
              <Button type="submit" size="large" full>{t(words.save)}</Button>
            </Stack>
          </form>
        </Dialog>, document.body
      )}
    </>
  );
}
