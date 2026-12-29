import { useState } from "react";
import { SimulatedNote } from "@/components";
import { useRun } from "@/data";
import type { Text2 } from "@/domain";
import { useLang } from "@/i18n";
import { Button, Card, Field, Row, Stack, Text, TextInput } from "@/ui";
import { westernDigits } from "./draft";
import { words } from "./strings";

/** Asked for once, before the first payout can be sent. Later changes go through staff. */
export function BankDetails() {
  const { t } = useLang();
  const run = useRun();
  const [problem, setProblem] = useState<{ field: "bank" | "last4"; message: Text2 }>();
  const error = (field: string) => problem?.field === field && t(problem.message);
  return (
    <Card>
      <form noValidate onChange={() => setProblem(undefined)} onSubmit={event => {
        event.preventDefault();
        const form = event.currentTarget;
        const data = new FormData(form);
        const bank = String(data.get("bank")).trim();
        const last4 = westernDigits(String(data.get("last4"))).trim();
        const found = !bank ? { field: "bank", message: words.required } as const
          : !/^\d{4}$/.test(last4) ? { field: "last4", message: words.fourDigits } as const : undefined;
        if (!found) return void run({ type: "addPayoutAccount", bank, last4 }, { success: words.bankSaved });
        setProblem(found);
        (form.elements.namedItem(found.field) as HTMLInputElement).focus();
      }}>
        <Stack gap={3} className="max-w-xl">
          <Text as="h2" strong>{t(words.bankDetails)}</Text>
          <Row gap={3} className="items-start">
            <Field label={t(words.bank)} error={error("bank")} className="min-w-0 grow basis-52">
              <TextInput name="bank" dir="auto" maxLength={60} autoComplete="off" required />
            </Field>
            <Field label={t(words.last4)} error={error("last4")} className="min-w-0 grow basis-32">
              <TextInput name="last4" dir="ltr" inputMode="numeric" maxLength={4} autoComplete="off" required />
            </Field>
          </Row>
          <Row className="justify-between">
            <SimulatedNote>{t(words.madeUp)}</SimulatedNote>
            <Button type="submit">{t(words.saveBank)}</Button>
          </Row>
        </Stack>
      </form>
    </Card>
  );
}
