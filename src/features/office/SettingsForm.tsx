"use client";

import { useState } from "react";
import { parseShekels } from "@/domain";
import { errorText, parcelSize } from "@/i18n";
import { Checkbox, Field, MoneyInput, PhoneInput, Row, Stack, Text, TimeInput } from "@/ui";
import { Icon } from "@/ui/icons";
import { Names, NumericInput, Save, useAction, useOffice } from "./common";
import { amountInput, names, value } from "./helpers";
import { w, week } from "./strings";

export function SettingsForm({ view }: { view: "service" | "prices" }) {
  const { t, state: { settings } } = useOffice();
  const { submit, setError, feedback, done } = useAction();
  const prices = view === "prices";
  const [rateError, setRateError] = useState(false);
  const surcharge = settings.sizeSurchargeAgorot;
  return <form onSubmit={event => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    if (prices) {
      const serviceFeeBps = parseShekels(value(data, "rate"));
      if (serviceFeeBps === null || serviceFeeBps > 10000) return setRateError(true);
      const [small, medium, large, returnFeeAgorot, maxAmountDueAgorot] =
        ["small", "medium", "large", "returnFee", "max"].map(key => parseShekels(value(data, key)));
      if (small === null || medium === null || large === null || returnFeeAgorot === null || maxAmountDueAgorot === null)
        return setError(errorText.bad_amount);
      submit({ type: "saveSettings", settings: {
        ...settings, serviceFeeBps, sizeSurchargeAgorot: { small, medium, large }, returnFeeAgorot, maxAmountDueAgorot,
        allowPartPayment: data.has("part"), payoutDueDays: Number(value(data, "due")),
      } });
    } else {
      const openFrom = value(data, "from");
      const openTo = value(data, "to");
      if (openFrom >= openTo) return setError(w.hoursError);
      submit({ type: "saveSettings", settings: {
        ...settings, carrierName: names(data, "carrier"),
        openFrom, openTo, workDays: data.getAll("day").map(Number), supportPhone: value(data, "support"),
      } });
    }
  }}>
    <Stack gap={5}>
      {prices ? <>
        <Field label={t(w.rate)} error={rateError && t(w.rateError)}>
          <NumericInput decimal name="rate" required defaultValue={settings.serviceFeeBps / 100}
            onInput={() => setRateError(false)} />
        </Field>
        <Text as="h2" strong>{t(w.surcharges)}</Text>
        <div className="grid grid-cols-3 gap-3">
          {(["small", "medium", "large"] as const).map(key => <Field label={t(parcelSize[key])} key={key}>
            <MoneyInput name={key} required defaultValue={amountInput(surcharge[key])} />
          </Field>)}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t(w.returnFee)}><MoneyInput name="returnFee" required defaultValue={amountInput(settings.returnFeeAgorot)} /></Field>
          <Field label={t(w.maxAmount)}><MoneyInput name="max" required defaultValue={amountInput(settings.maxAmountDueAgorot)} /></Field>
          <Field label={t(w.dueDays)}><NumericInput name="due" required defaultValue={settings.payoutDueDays} /></Field>
          <Checkbox name="part" label={t(w.allowPart)} defaultChecked={settings.allowPartPayment} />
        </div>
      </> : <>
        <div className="grid gap-4 sm:grid-cols-2">
          <Names field="carrier" value={settings.carrierName} en={w.carrierEn} ar={w.carrierAr} />
          <Field label={t(w.support)}><PhoneInput name="support" required defaultValue={settings.supportPhone} /></Field>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <Field label={t(w.open)}><TimeInput name="from" required defaultValue={settings.openFrom} /></Field>
          <Field label={t(w.shut)}><TimeInput name="to" required defaultValue={settings.openTo} /></Field>
        </div>
        <Field label={t(w.days)}><fieldset><Row>
          {week.map((text, i) => <Checkbox key={i} name="day" value={i} label={t(text)} defaultChecked={settings.workDays.includes(i)} />)}
        </Row></fieldset></Field>
      </>}
      {feedback}
      <Row className="justify-end">{done && <Icon name="verified" play label={t(w.saved)} />}<div className="w-full sm:w-36"><Save /></div></Row>
    </Stack>
  </form>;
}
