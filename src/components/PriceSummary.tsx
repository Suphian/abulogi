"use client";

import { pricesFor, split, type Agorot, type BuyerView, type Settings } from "@/domain";
import { formatMoney, useLang } from "@/i18n";
import { Facts, Text } from "@/ui";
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
  const { t, lang } = useLang();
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
    [t(priceWords.service, {
      rate: settings.serviceFeeBps / 100, total: `\u2066${formatMoney(price.amountDueAgorot, lang)}\u2069`,
    }), -price.serviceFeeAgorot],
    [t(priceWords.subtotal), price.amountDueAgorot - price.serviceFeeAgorot],
    [t(priceWords.driver), -price.feeAgorot],
    [t(netAgorot < 0 ? priceWords.deduction : priceWords.shop), netAgorot],
  ] as const;
  return (
    <dl className="ui-receipt" aria-live="polite" aria-atomic="true">
      {rows.map(([label, amount]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd><Money agorot={amount} /></dd>
        </div>
      ))}
    </dl>
  );
}
