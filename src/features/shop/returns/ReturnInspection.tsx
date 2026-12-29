import { useState } from "react";
import { When } from "@/components";
import { PackagePhoto } from "@/components/PackagePhoto";
import { useRun } from "@/data";
import type { Command, ErrorCode, Parcel } from "@/domain";
import { inspectionFor } from "@/domain/merchantHistory";
import { errorText, useLang } from "@/i18n";
import { Button, Field, Notice, Row, Select, Stack, Text } from "@/ui";
import { useShop } from "../shop";
import { words } from "../strings";
import { inspection as i } from "./strings";

type Condition = Extract<Command, { type: "inspectReturn" }>["condition"];
const choices: Condition[] = ["sellable", "damaged", "missing"];

export function ReturnInspection({ parcel }: { parcel: Parcel }) {
  const { state, actor, allowed } = useShop();
  const { t } = useLang();
  const run = useRun();
  const [condition, choose] = useState<Condition | "">("");
  const [error, show] = useState<ErrorCode>();
  if (!allowed("inspectReturn")) return null;
  const result = inspectionFor(state, actor, parcel.id);
  if (!result && !parcel.inspectionPending) return null;
  return <Stack gap={2}>
    <PackagePhoto parcel={parcel} stage="problem">
      <Text strong>{t(result ? i.condition : i.pending)}</Text>
    </PackagePhoto>
    {result ? <Row gap={2}>
      <Text strong>{t(i[result.condition])}</Text>
      <Text tone="muted"><When at={result.at} /></Text>
    </Row> : <form onSubmit={event => {
      event.preventDefault();
      if (!condition) return;
      const saved = run({ type: "inspectReturn", parcelId: parcel.id, condition }, { success: i.saved });
      if (!saved.ok) show(saved.error.code);
    }}>
      <Stack gap={2}>
        <Field label={t(i.condition)}>
          <Select required value={condition} onChange={event => choose(event.currentTarget.value as Condition)}
            options={[{ value: "", label: t(words.choose), disabled: true },
              ...choices.map(value => ({ value, label: t(i[value]) }))]} />
        </Field>
        {error && <Notice tone="bad" title={t(errorText[error])} />}
        <Button type="submit" disabled={!condition}>{t(i.save)}</Button>
      </Stack>
    </form>}
  </Stack>;
}
