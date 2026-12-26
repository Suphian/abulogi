"use client";

import { Suspense } from "react";
import { Money } from "@/components";
import { manifestCsv, type Parcel } from "@/domain";
import { formatDay, parcelStatus, shopLabelText } from "@/i18n";
import { Button, DataTable, EmptyState, Ltr, Row, Skeleton, Text, Workspace, type Column } from "@/ui";
import { Icon } from "@/ui/icons";
import { CsvDownload } from "./CsvDownload";
import { boardParcels, manifestStops, driverKey } from "./model";
import { DayPicker, navigate, useDispatchBoard } from "./shared";
import { s } from "./strings";

export function ManifestScreen({ driverId }: { driverId: string }) {
  return <Suspense fallback={<Skeleton />}><Manifest driverId={driverId} /></Suspense>;
}

function Manifest({ driverId }: { driverId: string }) {
  const { t, lang, day, state, actor, board } = useDispatchBoard();
  const run = board?.runs.find(run => driverKey(run.who) === driverId);
  const csv = manifestCsv(state, actor, driverId, day);
  if (!csv || !board || run?.who.kind !== "driver") return (
    <Workspace title={t(s.manifest)} back={{ href: "/dispatch", label: t(s.today) }}>
      <EmptyState title={t(s.missingDriver)} />
    </Workspace>
  );
  const stops = manifestStops(boardParcels(board), driverId, day);
  // The export lists the original amount due. Only active deliveries and pickups need collection.
  const active = new Set([...run.pickups.flatMap(group => group.parcels), ...run.deliveries].map(p => p.id));
  const total = stops.reduce((sum, p) => sum + (active.has(p.id) ? p.amountDueAgorot : 0), 0);
  const columns: Column<Parcel>[] = [
    { key: "stop", header: t(s.stop), cell: p => p.stopOrder },
    { key: "parcel", header: t(s.parcel), primary: true, cell: p => <Ltr>{p.id}</Ltr> },
    { key: "buyer", header: t(s.buyer), cell: p => <bdi>{p.buyer.name}</bdi> },
    { key: "phone", header: t(s.phone), cell: p => <Ltr>{p.buyer.phone}</Ltr> },
    { key: "town", header: t(s.town), cell: p => t(p.buyer.locality) },
    { key: "landmark", header: t(s.landmark), cell: p => <bdi>{p.buyer.landmark}</bdi> },
    { key: "collect", header: t(s.collect), cell: p => active.has(p.id) ? <Money agorot={p.amountDueAgorot} />
      : t(p.hold ? shopLabelText.on_hold : parcelStatus[p.status]) },
    { key: "sign", header: t(s.signature), cell: () => <Ltr>{"__________"}</Ltr> },
  ];
  return (
    <Workspace title={t(s.manifest)} actions={stops.length > 0 && (
      <div className="flex gap-2 print:hidden">
        <CsvDownload compact label={t(s.download)} text={csv} file={["manifest", driverId, day].join("-") + ".csv"} />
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
      <table className="hidden w-full print:table">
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
