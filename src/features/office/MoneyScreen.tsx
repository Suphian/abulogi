"use client";

import { startTransition, useOptimistic, useState } from "react";
import { Money, When } from "@/components";
import { useWorkspaceMenu } from "@/components/Shell";
import {
  driversFor, moneyLedger, overview, payoutsFor, remittancesFor, type LedgerRow, type Overview,
} from "@/domain";
import { entryStage, formatDay, formatMoney, ledgerKind, paymentMethod } from "@/i18n";
import {
  BarList, Button, DayInput, EmptyState, Field, GroupedList, List, ListRow, Ltr, Notice, SearchInput, Select,
  Row, StateIcon, Text, type LineProps,
} from "@/ui";
import { useDesktop } from "@/ui/frame";
import { Icon } from "@/ui/icons";
import { change, Disclosure, download, Missing, Office, useOffice } from "./common";
import { csv, matches } from "./helpers";
import { HandoverDetails } from "./Handover";
import { OfficeWorkspace as Workspace } from "./OfficeWorkspace";
import { PlaceRows } from "./PlaceRows";
import { ParcelDetails } from "./ParcelDetails";
import { PayoutDetails, ShopDetails } from "./PayoutDetails";
import { places, w } from "./strings";
import { WorkQueue } from "./WorkQueue";

export function MoneyScreen() {
  return <Office roles={["owner", "finance", "admin"]}><MoneyBook /></Office>;
}

const clearDetails = { parcel: null, action: null, shop: null, payout: null, handover: null, line: null, entry: null };
const clearFilters = { from: null, to: null, kind: null, store: null, q: null };
const kinds = { ...ledgerKind, part: w.part };

function useMoneySide() {
  const { panel, t, state, actor, params, shops } = useOffice();
  const parcel = params.get("parcel");
  const payout = params.get("payout");
  const shop = params.get("shop");
  const handover = params.get("handover");
  const close = () => change(clearDetails, true);
  if (parcel !== null) return panel(parcel, t(w.parcel), <ParcelDetails id={parcel} payments />,
    () => change({ parcel: null, action: null, entry: null }, true));
  if (handover !== null) return panel(handover, t(w.handover),
    <HandoverDetails item={remittancesFor(state, actor).find(r => r.id === handover)} />, close);
  if (payout !== null) return panel(payout, t(w.payout),
    <PayoutDetails batch={payoutsFor(state, actor).find(p => p.id === payout)} />, close);
  if (shop !== null) return panel(shop, t(w.shop), <ShopDetails shop={shops.find(s => s.id === shop)} />, close);
}

function MoneyBook() {
  const { t, state, actor, params, now, shops, lang, say, users } = useOffice();
  const desktop = useDesktop();
  const side = useMoneySide();
  const place = params.get("place");
  const from = params.get("from") || "";
  const to = params.get("to") || "";
  const shopId = params.get("store") || "";
  const kind = params.get("kind") || "";
  const query = params.get("q") || "";
  const [search, setSearch] = useOptimistic(query);
  const filtered = !!(from || to || shopId || kind);
  const [filters, setFilters] = useState(filtered);
  const searching = !!query || filtered;
  const totals = overview(state, actor, now);
  if (!totals) return <Workspace title={t(w.money)}><Missing /></Workspace>;
  if (place !== null) return <PlaceRows place={place} side={side} />;
  const invalid = !!(from && to && from > to);
  const filter = { from, to, shopId };
  const book = moneyLedger(state, actor, filter);
  const shopName = (row: LedgerRow) => shops.find(s => s.id === row.shopId)?.name;
  const title = (row: LedgerRow) => t(row.part ? w.part : ledgerKind[row.kind]);
  const people = new Map([...users, ...driversFor(state, actor)].map(user => [user.id, t(user.name)]));
  people.set("carrier", t(state.settings.carrierName));
  const recordedBy = (id: string) => people.get(id) ?? id;
  const rows = book.filter(row => {
    if (kind && (kind === "part" ? !row.part : row.kind !== kind)) return false;
    const name = shopName(row);
    return matches(query, name?.en, name?.ar, row.parcelId, row.number, row.by, recordedBy(row.by), row.payoutId,
      row.note, row.note && say(row.note),
      row.remittanceId, title(row), row.method && t(paymentMethod[row.method]), formatMoney(row.amountAgorot, lang));
  });
  function exportRows() {
    download("money", csv([
      [w.date, w.kind, w.shop, w.parcel, w.amount, w.status, w.how, w.number, w.by, w.note].map(text => t(text)),
      ...rows.map(r => [r.at, title(r), shopName(r)?.[lang], r.parcelId, r.amountAgorot / 100,
        r.stage && t(entryStage[r.stage]), r.method && t(paymentMethod[r.method]), r.number, recordedBy(r.by), r.note && say(r.note)]),
    ]));
  }
  const handovers = new Map(remittancesFor(state, actor).map(r => [r.id, r.status]));
  const lines = rows.map(row => {
    const handover = row.kind === "handover" ? handovers.get(row.id) : undefined;
    const name = shopName(row);
    const detail = row.parcelId ? { parcel: row.parcelId } : row.payoutId ? { payout: row.payoutId } : { handover: row.remittanceId! };
    const line: LineProps = {
      icon: <StateIcon shape={row.kind === "refund" ? "back" : row.stage === "short" || handover === "short" ? "stopped"
        : row.stage === "held" || row.stage === "handed_over" || handover === "submitted" ? "empty" : row.kind === "fee" ? "closed" : "done"}
        label={row.stage ? t(entryStage[row.stage]) : handover ? t(handover === "matched" ? w.matched : handover === "short" ? w.shortage : w.waiting) : undefined} />,
      title: title(row), id: row.parcelId && <Ltr>{row.parcelId}</Ltr>,
      note: <>{row.parcelId && <span className="lg:hidden"><Ltr>{row.parcelId}</Ltr>{t(w.separator)}</span>}
        {name ? t(name) : row.number && <Ltr className="lg:hidden">{row.number}</Ltr>}</>,
      meta: [
        { key: "ref", value: row.number && <Ltr>{row.number}</Ltr>, width: 125 },
        { key: "date", value: <When at={row.at} />, width: 170 },
      ],
      endNote: <><span className="lg:hidden">{formatDay(row.at, lang)}</span>
        <span className="hidden lg:inline">{row.method && t(paymentMethod[row.method])}</span></>,
      end: <Money agorot={row.amountAgorot} />,
      selected: params.has("entry") ? params.get("entry") === row.id :
        Object.entries(detail).some(([key, id]) => params.get(key) === id),
      onSelect: () => change({ ...clearDetails, ...detail, entry: row.id }),
    };
    return { key: row.id, ...line };
  });
  const clear = () => change({ ...clearFilters, ...clearDetails }, true);
  function searchBook(value: string) {
    startTransition(() => {
      setSearch(value);
      change({ q: value }, true);
    });
  }
  const filterButton = <Button variant={desktop ? "secondary" : "quiet"}
    aria-expanded={filters} onClick={() => setFilters(!filters)}>{t(w.filter)}</Button>;
  const exportButton = <Button variant={desktop ? "secondary" : "quiet"} disabled={!lines.length}
    icon={<Icon name="download" />} onClick={exportRows}>{t(w.csv)}</Button>;
  return <Workspace title={t(w.money)} side={side}
    actions={desktop ? exportButton : filterButton}
    bar={(desktop || filters || searching) && <>
      <div className="min-w-0 max-w-sm flex-1">
        <SearchInput label={t(w.search)} placeholder={t(w.search)} value={search} onChange={e => searchBook(e.currentTarget.value)} />
      </div>
      {desktop && filterButton}
      {filtered && lines.length > 0 && <Button variant="quiet" onClick={clear}>{t(w.clear)}</Button>}
    </>}>
    {filters && <div className="grid grid-cols-2 gap-3 p-4 xl:grid-cols-4">
      <Field label={t(w.from)}><DayInput value={from} onChange={e => change({ from: e.currentTarget.value }, true)} /></Field>
      <Field label={t(w.to)}><DayInput value={to} onChange={e => change({ to: e.currentTarget.value }, true)} /></Field>
      <Field label={t(w.kind)}><Select value={kind} onChange={e => change({ kind: e.currentTarget.value }, true)}
        options={[{ value: "", label: t(w.all) }, ...Object.entries(kinds).map(([value, text]) => ({ value, label: t(text) }))]} /></Field>
      <Field label={t(w.shop)}><Select value={shopId} onChange={e => change({ store: e.currentTarget.value }, true)}
        options={[{ value: "", label: t(w.all) }, ...shops.map(s => ({ value: s.id, label: t(s.name) }))]} /></Field>
      {!desktop && <div className="col-span-2">{exportButton}</div>}
    </div>}
    {invalid && <Notice title={t(w.badDates)} tone="bad" />}
    {!searching && <>
      <WorkQueue moneyOnly />
      <MoneyBars totals={totals} />
    </>}
    <GroupedList label={t(w.book)} groups={lines.length ? [{
      key: searching ? "results" : "book", title: t(w.book), count: lines.length, lines, startsClosed: !searching && !side,
    }] : []} empty={<EmptyState title={t(searching ? w.none : w.noEntries)}
      action={searching && <Button variant="secondary" onClick={clear}>{t(w.clear)}</Button>} />} />
  </Workspace>;
}

function MoneyBars({ totals }: { totals: Overview }) {
  const { t } = useOffice();
  const { counts } = useWorkspaceMenu();
  const desktop = useDesktop();
  const keys = Object.keys(places) as (keyof typeof places)[];
  const overdue = totals.overdueShops > 0 && <Row>
    <Button variant="secondary" onClick={() => change({ ...clearDetails, place: "overdue" })}>
      {t(w.overdue)} <Text tone="bad">{totals.overdueShops}</Text>
    </Button>
  </Row>;
  if (!desktop) return <div className="px-4">
    {overdue && <div className="pt-3">{overdue}</div>}
    <Disclosure title={t(w.places)} open={!counts.money && !overdue}>
      <List>{keys.map(key => <ListRow key={key} title={t(places[key])}
        trailing={<Money agorot={totals[key]} />} onClick={() => change({ ...clearDetails, place: key })} />)}</List>
    </Disclosure>
  </div>;
  return <div className="px-4">
    <Disclosure title={t(w.places)} open={!counts.money}>
      {overdue}
      <div className="[&>ul]:grid! [&>ul]:gap-x-8! [&>ul]:gap-y-2! md:[&>ul]:grid-cols-2">
        <BarList items={keys.map(key => ({
          value: totals[key],
          label: <Button variant="quiet" onClick={() => change({ ...clearDetails, place: key })}>
            {t(places[key])}
          </Button>,
          display: <span className="inline-flex h-full items-center"><Money agorot={totals[key]} /></span>,
        }))} />
      </div>
    </Disclosure>
  </div>;
}
