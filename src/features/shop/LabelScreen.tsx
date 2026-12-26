"use client";

import type { ReactNode } from "react";
import { Money } from "@/components";
import { isEditable, shopsFor, type Text2 } from "@/domain";
import { parcelSize, useLang } from "@/i18n";
import { Button, Divider, EmptyState, LabelSheet, Ltr, QrCode, Row, Stack, Text, Workspace } from "@/ui";
import { Icon } from "@/ui/icons";
import { shipmentPath, useShop } from "./shop";
import { words } from "./strings";

function Both({ value }: { value: Text2 }) {
  return (
    <Row gap={1} className="justify-between">
      <bdi lang="en">{value.en}</bdi>
      <bdi lang="ar">{value.ar}</bdi>
    </Row>
  );
}

function LabelField({ title, children }: { title: Text2; children: ReactNode }) {
  return (
    <Stack gap={1}>
      <Text as="div" tone="muted" size="small"><Both value={title} /></Text>
      {children}
    </Stack>
  );
}

export function LabelScreen({ id }: { id: string }) {
  const { state, actor, find } = useShop();
  const { t } = useLang();
  const parcel = find(id);
  const shop = shopsFor(state, actor).find(item => item.id === parcel?.shopId);
  const area = state.areas.find(item => item.id === parcel?.buyer.areaId);
  const ready = parcel && shop && isEditable(parcel);
  const unavailable = !parcel || !shop ? words.missing :
    parcel.status === "cancelled" ? words.cancelled : words.labelClosed;
  return (
    <Workspace title={t(words.label)} width="reading"
      back={{ label: t(words.back), href: parcel ? shipmentPath(id) : "/shop/shipments" }}
      actions={ready && <Button icon={<Icon name="print" />} onClick={() => window.print()}>{t(words.print)}</Button>}>
      {!ready ? <EmptyState title={t(unavailable)} /> : (
        <LabelSheet className="mx-auto">
          <Stack dir="ltr" gap={3}>
            <div className="flex items-center gap-2">
              <Stack gap={1} className="flex-1">
                <Text strong lang="en">{shop.name.en}</Text>
                <Text lang="ar"><bdi>{shop.name.ar}</bdi></Text>
                <Text size="display" strong><Ltr>{id}</Ltr></Text>
              </Stack>
              <div className="w-1/3"><QrCode value={id} label={t(words.code)} /></div>
            </div>
            <Divider />
            <LabelField title={words.buyer}>
              <Row className="justify-between" gap={1}>
                <Text strong size="lead"><bdi>{parcel.buyer.name}</bdi></Text>
                <Text size="lead"><Ltr>{parcel.buyer.phone}</Ltr></Text>
              </Row>
            </LabelField>
            <Stack gap={1}>
              {area && <Both value={area.name} />}
              <Text strong as="div" size="lead"><Both value={parcel.buyer.locality} /></Text>
            </Stack>
            <LabelField title={words.landmark}>
              <Text dir="auto">{parcel.buyer.landmark}</Text>
            </LabelField>
            <LabelField title={words.size}><Both value={parcelSize[parcel.size]} /></LabelField>
            <Divider />
            {parcel.payment === "prepaid" ? (
              <Text as="div" size="lead" strong><Both value={words.prepaid} /></Text>
            ) : (
              <LabelField title={words.collect}>
                <Text strong size="display"><Money agorot={parcel.amountDueAgorot} /></Text>
              </LabelField>
            )}
          </Stack>
        </LabelSheet>
      )}
    </Workspace>
  );
}
