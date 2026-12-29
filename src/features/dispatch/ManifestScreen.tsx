"use client";

import { Suspense } from "react";
import { Money } from "@/components";
import { placeLabel, placeText } from "@/components/PickupPlace";
import { placeWords } from "@/components/PickupPlace/strings";
import { manifestCsv, shopsFor, type Parcel } from "@/domain";
import { windowText } from "@/domain/context";
import { codeText, manifestRow } from "@/domain/contacts";
import { pickupOf, placeTitle } from "@/domain/pickups";
import { csv } from "@/i18n/csv";
import { formatDay, parcelStatus, shopLabelText } from "@/i18n";
import { Button, DataTable, EmptyState, Ltr, PhoneNumber, Row, Skeleton, Text, Workspace, type Column } from "@/ui";
import { Icon } from "@/ui/icons";
import { CsvDownload } from "./CsvDownload";
import { boardParcels, manifestStops, driverKey } from "./model";
import { DayPicker, navigate, useDispatchBoard } from "./shared";
import { fileWords } from "./import/strings";
import { s } from "./strings";

export function ManifestScreen({ driverId }: { driverId: string }) {
  return <Suspense fallback={<Skeleton />}><Manifest driverId={driverId} /></Suspense>;
}

function Manifest({ driverId }: { driverId: string }) {
  const { t, lang, day, state, actor, board, say } = useDispatchBoard();
  const run = board?.runs.find(run => driverKey(run.who) === driverId);
  if (!manifestCsv(state, actor, driverId, day) || !board || run?.who.kind !== "driver") return (
    <Workspace title={t(s.manifest)} back={{ href: "/dispatch", label: t(s.today) }}>
      <EmptyState title={t(s.missingDriver)} />
    </Workspace>
  );
  const shops = shopsFor(state, actor);
  const stops = manifestStops(boardParcels(board), driverId, day).map(p => ({ ...manifestRow(state, actor, p), place: shopEnd(p), label: placeLabel(p) }));
  /** Where the driver collects this parcel, or takes it back. Other stops do not need it. */
  function shopEnd(p: Parcel) {
    const shop = shops.find(shop => shop.id === p.shopId);
    if (!shop || !["confirmed", "returning"].includes(p.status)) return "";
    const place = pickupOf(state, p);
    return placeText({ ...place, name: placeTitle(shop, place) }, { t, say });
  }
  // Only active deliveries and pickups need collection.
  const download = csv([
    [s.stop, s.parcel, s.window, s.buyer, s.privateLine, s.driverCode, s.town, s.landmark, fileWords.due, placeWords.place].map(text => t(text)),
    ...stops.map(p => [p.stopOrder ?? "", p.id, windowText(p.window), say(p.buyer.name), p.call?.number, p.call && codeText(p.call.code),
      t(p.buyer.locality), say(p.buyer.landmark), (p.amountDueAgorot / 100).toFixed(2), p.place]),
  ]);
  const active = new Set([...run.pickups.flatMap(group => group.parcels), ...run.deliveries].map(p => p.id));
  const total = stops.reduce((sum, p) => sum + (active.has(p.id) ? p.amountDueAgorot : 0), 0);
  const columns: Column<(typeof stops)[number]>[] = [
    { key: "stop", header: t(s.stop), cell: p => p.stopOrder },
    { key: "parcel", header: t(s.parcel), primary: true, cell: p => {
      const place = p.place;
      return <><Ltr>{p.id}</Ltr>{place && <Text as="div" size="small" tone="muted" className="lg:max-w-36 xl:max-w-52 print:max-w-52">
        {t(p.label)} <bdi>{place}</bdi>
      </Text>}</>;
    } },
    { key: "buyer", header: t(s.buyer), cell: p => <bdi>{say(p.buyer.name)}</bdi> },
    { key: "call", header: t(s.privateLine), cell: p => p.call && <>
      <PhoneNumber value={p.call.number} />
      <div>{t(s.code)} <Ltr className="whitespace-nowrap">{codeText(p.call.code)}</Ltr></div>
    </> },
    { key: "town", header: t(s.town), cell: p => t(p.buyer.locality) },
    { key: "landmark", header: t(s.landmark), cell: p => <bdi>{say(p.buyer.landmark)}</bdi> },
    { key: "collect", header: t(s.collect), cell: p => active.has(p.id) ? <Money agorot={p.amountDueAgorot} />
      : t(p.hold ? shopLabelText.on_hold : parcelStatus[p.status]) },
    { key: "sign", header: t(s.signature), cell: () => <Ltr>{"__________"}</Ltr> },
  ];
  return (
    <Workspace title={t(s.manifest)} actions={stops.length > 0 && (
      <div className="flex gap-2 print:hidden">
        <CsvDownload compact label={t(fileWords.download)} text={download} file={["manifest", driverId, day].join("-") + ".csv"} />
        <Button icon={<Icon name="print" />} onClick={() => window.print()}>{t(s.print)}</Button>
      </div>
    )} bar={<Row className="w-full justify-between">
      <Text strong>{t(run.who.user.name)}</Text>
      <span className="print:hidden"><DayPicker day={day} onChange={day => navigate({ day })} /></span>
      <span className="hidden print:block">{formatDay(day, lang)}</span>
      <Button variant="quiet" className="print:hidden" href={"/dispatch?driver=" + encodeURIComponent(driverId) + "&day=" + day}>{t(s.run)}</Button>
    </Row>}>
      <div className="print:hidden">
        <DataTable label={t(s.manifest)} rows={stops} rowKey={p => p.id} empty={<EmptyState title={t(s.noStops)} />} columns={columns} />
      </div>
      {/* A4 is narrower than the tablet breakpoint. Keep the columns and repeat headings on paper. */}
      <table className="hidden w-full wrap-normal print:table">
        <thead><tr>{columns.map(c => <th scope="col" className="px-1 py-3 text-start" key={c.key}>{c.header}</th>)}</tr></thead>
        <tbody>{stops.map(p => <tr key={p.id} className="break-inside-avoid">
          {columns.map(c => <td key={c.key} className="px-1 py-3">{c.cell(p)}</td>)}
        </tr>)}</tbody>
      </table>
      {stops.length > 0 && <Row className="justify-between p-4">
        <Text strong>{t(s.total)} · {stops.length}</Text>
        <Text strong>{t(s.collect)} <Money agorot={total} /></Text>
      </Row>}
    </Workspace>
  );
}
