"use client";

import { Icon } from "@/ui/icons";
import { shopLabel, type BoardStatus, type MoneyStatus, type Parcel, type ParcelStatus, type ShopLabel } from "@/domain";
import { holdReason, moneyStatus, parcelStatus, shopLabelText, useLang } from "@/i18n";
import { words as shipment } from "@/features/shop/strings";
import { Pill, Text, type Tone } from "@/ui";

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

export function ShopStatusPill({ parcel, board, heading }: { parcel: Parcel; board?: BoardStatus | null; heading?: boolean }) {
  const { t } = useLang();
  const label = shopLabel(parcel);
  const waiting = board?.state === "no_takers";
  const delivered = parcel.status === "delivered" && (label === "paid" || label === "refunded");
  const text = delivered ? [t(shipment.delivered), t(shopLabelText[label])].join(" · ")
    : waiting ? t(shipment.noTakers) : t(shopLabelText[label]);
  if (heading) return <Text as="h2" size="title" strong>{text}</Text>;
  return <Pill tone={waiting ? "warn" : shopTone[label]}>{text}</Pill>;
}

export function HoldPill({ hold }: { hold: Parcel["hold"] }) {
  const { t } = useLang();
  if (!hold) return null;
  return (
    <Pill tone="warn" icon={<Icon name="onHold" />}>
      {[t(shopLabelText.on_hold), t(holdReason[hold.reason])].join(" · ")}
    </Pill>
  );
}
