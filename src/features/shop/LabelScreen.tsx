"use client";

import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { isEditable, shopsFor } from "@/domain";
import { holdReason, useLang } from "@/i18n";
import { Button, EmptyState, Ltr, Notice, Row, Skeleton, Stack, Text, Workspace } from "@/ui";

const QrCode = dynamic(() => import("@/ui/qr").then(m => m.QrCode), { ssr: false });
import { shipmentPath, useShop } from "./shop";
import { words } from "./strings";

export function LabelScreen({ id }: { id: string }) {
  return <Suspense fallback={<Skeleton />}><PickupCodes key={id} id={id} /></Suspense>;
}

function PickupCodes({ id }: { id: string }) {
  const { state, actor, find, shopId } = useShop();
  const { t } = useLang();
  const selection = useSearchParams().get("ids");
  const [current, setCurrent] = useState(id);
  // Every ID in a pasted batch link must still belong to this shop. Keep the
  // current slot after a handoff so a second scan cannot silently pick the next box.
  const ids = [...new Set([id, ...(selection?.split(",") ?? [])])].filter(key => find(key));
  const index = ids.indexOf(current);
  const parcel = index < 0 ? null : find(current);
  const shop = shopsFor(state, actor).find(item => item.id === shopId);
  const many = ids.length > 1;
  const last = index === ids.length - 1;
  return (
    <Workspace title={t(words.label)} width="reading"
      back={{ label: t(words.back), href: parcel && !many ? shipmentPath(parcel.id) : "/shop/shipments" }}>
      {!parcel || !shop ? <EmptyState title={t(words.missing)} /> : (
        <Stack gap={4} className="mx-auto w-full max-w-sm">
          <Stack gap={2} className="items-center text-center" aria-live="polite" aria-atomic="true">
            <Text tone="muted"><bdi>{t(shop.name)}</bdi></Text>
            <Text size="display" strong><Ltr>{parcel.id}</Ltr></Text>
            {many && <Text tone="muted">{t(words.invoice)} · <Ltr>{parcel.invoiceNumber}</Ltr></Text>}
            {isEditable(parcel) ? <>
              <QrCode value={parcel.id} label={t(words.code)} />
              <Text strong size="lead">{t(words.showDriver)}</Text>
              {parcel.hold && <Notice tone="warn" title={t(holdReason[parcel.hold.reason])} />}
              {parcel.status === "submitted" && <Text tone="muted">{t(words.finding)}</Text>}
            </> : parcel.status === "cancelled"
              ? <Notice tone="warn" title={t(words.cancelled)} />
              : <Notice tone="good" title={t(words.collectedAtShop)} />}
          </Stack>
          {many && <Row gap={1} className="justify-between">
            <Button variant="secondary" disabled={!index} onClick={() => setCurrent(ids[index - 1])}>
              {t(words.previousQr)}
            </Button>
            <Text tone="muted" role="status">{t(words.qrPosition, { current: index + 1, total: ids.length })}</Text>
            {last ? <Button href="/shop/shipments">{t(words.qrDone)}</Button>
              : <Button onClick={() => setCurrent(ids[index + 1])}>{t(words.nextQr)}</Button>}
          </Row>}
          <Text tone="muted" className="text-center" size="small">{t(words.codeHint)}</Text>
        </Stack>
      )}
    </Workspace>
  );
}
