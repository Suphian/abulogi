"use client";

import { words as common } from "@/components/strings";
import { Money, When } from "@/components";
import { useRun } from "@/data";
import { itemDue, pricesFor, type Agorot, type BoardStatus, type Parcel } from "@/domain";
import { formatTime, useLang, vehicleKind } from "@/i18n";
import { Button, Ltr, Row, Stack, Text } from "@/ui";
import { useShop } from "./shop";
import { words } from "./strings";

export function BoardInfo({ board }: { board: BoardStatus }) {
  const { t } = useLang();
  const { driver, drivers } = board;
  if (board.state === "accepted") return !driver ? t(common.carrier) : (
    <span>{t(driver.name)}{driver.vehicle && <> · <bdi>{driver.vehicle.name || t(vehicleKind[driver.vehicle.kind])}</bdi></>}</span>
  );
  if (!drivers) return t(words.unavailable);
  return t(drivers === 1 ? words.oneDriver : drivers === 2 ? words.twoDrivers : words.drivers, { count: drivers });
}

export function PickupTime({ parcel, compact }: { parcel: Parcel; compact?: boolean }) {
  const { lang, t } = useLang();
  if (!parcel.pickupAt) return compact ? null : <span>{t(words.immediatePickup)}</span>;
  return compact ? <Ltr>{formatTime(parcel.pickupAt, lang)}</Ltr> : <When at={parcel.pickupAt} />;
}

export function PickupStatus({ parcel, board, compact }: { parcel: Parcel; board: BoardStatus; compact?: boolean }) {
  const { t } = useLang();
  const cancelled = board.state === "finding" && parcel.history.some(e =>
    (e.type === "pickup_cancelled" || e.type === "unassigned") && e.at === board.since);
  return (
    <Stack gap={2}>
      {cancelled && <Text>{t(words.lookingAgain)}</Text>}
      <Row gap={2} className="justify-between">
        <Text strong={!compact} tone={compact && board.state !== "accepted" ? "muted" : "ink"}><BoardInfo board={board} /></Text>
        {(board.state === "accepted" || parcel.pickupAt) && <PickupTime parcel={parcel} />}
      </Row>
      {(!compact || board.raiseToAgorot != null) && <Row gap={3}>
        <Text tone="muted">{t(words.feeAgorot)} <Money agorot={parcel.feeAgorot} /></Text>
        {!compact && <Text>{t(words.door)} <Money agorot={parcel.amountDueAgorot} /></Text>}
      </Row>}
      {board.state === "no_takers" && board.raiseToAgorot !== undefined && (
        <RaiseFee parcel={parcel} suggestion={board.raiseToAgorot} compact={compact} />
      )}
    </Stack>
  );
}

export function RaiseFee({ parcel, suggestion, onRaised, compact }: {
  parcel: Parcel; suggestion: Agorot; onRaised?: () => void; compact?: boolean;
}) {
  const { t } = useLang();
  const { state, allowed } = useShop();
  const run = useRun();
  if (!allowed("raiseFee")) return null;
  const preview = pricesFor(itemDue(parcel), suggestion, {
    ...state.settings, serviceFeeBps: parcel.serviceFeeBps,
  });
  return (
    <Row gap={2}>
      <Button onClick={() => {
        const result = run({ type: "raiseFee", parcelId: parcel.id, feeAgorot: suggestion }, { success: words.raised });
        if (result.ok) onRaised?.();
      }}>
        {t(words.raise)} <Money agorot={suggestion} />
      </Button>
      <Text strong={!compact}>{t(compact ? words.updatedTotal : words.newTotal)} <Money agorot={preview.amountDueAgorot} /></Text>
    </Row>
  );
}
