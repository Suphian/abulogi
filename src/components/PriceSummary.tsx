"use client";

import { pricesFor, split, type Agorot, type BuyerView, type Settings } from "@/domain";
import { useLang } from "@/i18n";
import { Facts, Row, Stack, Text } from "@/ui";
import { Money } from "./format";
import { priceWords } from "./strings";

interface Props {
  itemAgorot: Agorot;
  feeAgorot: Agorot;
  prepaid: boolean;
  settings: Settings;
}

type CustomerPrices = Pick<BuyerView, "payment" | "itemAgorot" | "feeAgorot" | "amountDueAgorot">;

export function PriceSummary(props: Props | { buyer: CustomerPrices }) {
  const { t } = useLang();
  if ("buyer" in props) {
    const { buyer } = props;
    return <Facts items={[
      { key: "item", label: t(priceWords.item), value: buyer.payment === "prepaid"
        ? t(priceWords.itemPaid) : <Money agorot={buyer.itemAgorot} /> },
      { key: "delivery", label: t(priceWords.delivery), value: <Money agorot={buyer.feeAgorot} /> },
      { key: "total", label: t(priceWords.total), value: <Text strong><Money agorot={buyer.amountDueAgorot} /></Text> },
    ]} />;
  }
  const { itemAgorot, feeAgorot, prepaid, settings } = props;
  const price = pricesFor(prepaid ? 0 : itemAgorot, feeAgorot, settings);
  const { netAgorot } = split(price.amountDueAgorot, price.feeAgorot, price.serviceFeeAgorot);
  const rows = [
    [t(priceWords.customer), price.amountDueAgorot],
    [t(priceWords.driver), price.feeAgorot],
    [t(priceWords.service, { rate: settings.serviceFeeBps / 100 }), price.serviceFeeAgorot],
    [t(priceWords.shop), netAgorot],
  ] as const;
  return (
    <Stack gap={1} aria-live="polite">
      {rows.map(([label, amount], i) => (
        <Row key={label} className="justify-between">
          <Text strong={i === 3}>{label}</Text>
          <Text strong={i === 3}><Money agorot={amount} /></Text>
        </Row>
      ))}
    </Stack>
  );
}
