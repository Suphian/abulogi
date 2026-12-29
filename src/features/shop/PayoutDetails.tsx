import { Money, parcelLine, SimulatedNote, useParcelOptions, When } from "@/components";
import type { MoneyEntry, Parcel, Payout } from "@/domain";
import { useLang } from "@/i18n";
import { Facts, GroupedList, Line, Ltr, Row, Stack, StateIcon, Text } from "@/ui";
import { payoutBreakdown } from "./presentation";
import { words } from "./strings";

type Interaction = { selected: boolean; onSelect: () => void };

export function refundLine(label: string, entry: MoneyEntry, parcelId: string, interaction: Interaction) {
  return {
    ...interaction, key: entry.id, title: <>{label} <Ltr>{parcelId}</Ltr></>,
    note: <Ltr>{entry.number}</Ltr>, icon: <StateIcon shape="back" />,
    end: <Money agorot={-entry.amountAgorot} />,
  };
}

export function PayoutDetails({ payout, parcels, select }: {
  payout: Payout; parcels: Parcel[]; select: (id: string) => Interaction;
}) {
  const { t } = useLang();
  const options = useParcelOptions();
  const { collected, refunds } = payoutBreakdown(payout.lines, parcels);
  const lines = payout.lines.flatMap(line => {
    const parcel = parcels.find(item => item.id === line.parcelId);
    if (!parcel) return [];
    const row = parcelLine(parcel, { ...options, ...select(parcel.id), shop: true });
    return [{
      ...row, key: parcel.id, id: undefined, title: <>{row.id} {row.title}</>,
      note: <Ltr>{parcel.invoiceNumber}</Ltr>, endNote: undefined,
      end: payout.lines.length > 1 ? <Money agorot={line.netAgorot} /> : undefined,
    }];
  });
  return (
    <>
      <Stack className="p-4" gap={3}>
        <Row className="justify-between lg:ps-9">
          <Text strong>{t(words[payout.status])}</Text>
          <When at={payout.paidAt ?? payout.preparedAt} />
        </Row>
        {payout.reference && <>
          <Facts items={[{ key: "ref", label: t(words.transfer), value: <Ltr>{payout.reference}</Ltr> }]} />
          <SimulatedNote>{t(words.pretend)}</SimulatedNote>
        </>}
      </Stack>
      <Line icon={null} title={t(words.collected)} end={<Money agorot={collected} />} />
      {refunds.map(({ entry, parcelId }) => {
        const { key, ...line } = refundLine(t(words.refund), entry, parcelId, select(parcelId));
        return <Line key={key} {...line} />;
      })}
      <Line icon={null} title={t(words.driverShare)} end={<Money agorot={-payout.driverFeesAgorot} />} />
      <Line icon={null} title={t(words.service)} end={<Money agorot={-payout.serviceFeesAgorot} />} />
      <Line icon={null} title={t(words.receive)} end={<Text strong><Money agorot={payout.netAgorot} /></Text>} />
      <GroupedList label={t(words.parcels)}
        groups={[{ key: payout.id, title: t(words.parcels), count: lines.length, lines }]} />
    </>
  );
}
