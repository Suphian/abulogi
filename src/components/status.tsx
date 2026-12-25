"use client";

import { PauseCircle } from "lucide-react";
import { shopLabel, type MoneyStatus, type Parcel, type ParcelStatus, type ShopLabel } from "@/domain";
import { holdReason, moneyStatus, parcelStatus, shopLabelText, useLang } from "@/i18n";
import { Pill, type Tone } from "@/ui";

const parcelTone: Record<ParcelStatus, Tone> = {
  submitted: "neutral",
  confirmed: "info",
  picked_up: "info",
  out_for_delivery: "info",
  attempt_failed: "bad",
  delivered: "good",
  returning: "warn",
  returned: "neutral",
  cancelled: "neutral",
};

const moneyTone: Record<MoneyStatus, Tone> = {
  to_collect: "neutral",
  nothing_to_collect: "neutral",
  part_paid: "warn",
  collected: "info",
  short: "bad",
  reconciled: "good",
  in_payout: "info",
  paid: "good",
  refunded: "neutral",
  closed: "neutral",
};

const shopTone: Record<ShopLabel, Tone> = {
  ...parcelTone,
  problem: "bad",
  on_hold: "warn",
  delivered_part_paid: "warn",
  delivered_payout_pending: "info",
  paid: "good",
  refunded: "neutral",
};

export function ParcelStatusPill({ status }: { status: ParcelStatus }) {
  const { t } = useLang();
  return <Pill tone={parcelTone[status]}>{t(parcelStatus[status])}</Pill>;
}

export function MoneyStatusPill({ status }: { status: MoneyStatus }) {
  const { t } = useLang();
  return <Pill tone={moneyTone[status]}>{t(moneyStatus[status])}</Pill>;
}

export function ShopStatusPill({ parcel }: { parcel: Parcel }) {
  const { t } = useLang();
  const label = shopLabel(parcel);
  return <Pill tone={shopTone[label]}>{t(shopLabelText[label])}</Pill>;
}

export function HoldPill({ hold }: { hold: Parcel["hold"] }) {
  const { t } = useLang();
  if (!hold) return null;
  return (
    <Pill tone="warn" icon={<PauseCircle />}>
      {[t(shopLabelText.on_hold), t(holdReason[hold.reason])].join(" · ")}
    </Pill>
  );
}
