"use client";

import { redirect, usePathname, useRouter, useSearchParams } from "next/navigation";
import { startTransition, Suspense, useEffect, useOptimistic, useState } from "react";
import { FragileNote, HolderText, parcelLine, useParcelOptions, When } from "@/components";
import { words as common } from "@/components/strings";
import { boardStatusFor, isEditable, parcelsFor, type Parcel } from "@/domain";
import { driverUpdateKind, formatBox, holdReason, searchLocalizedParcels, useLang } from "@/i18n";
import {
  Button, EmptyState, GroupedList, SearchInput, Skeleton,
  StateIcon, Text, Workspace, type LineGroup, type StateShape,
} from "@/ui";
import { useDesktop } from "@/ui/frame";
import { Icon } from "@/ui/icons";
import { ResponsiveFilter } from "@/ui/responsive-filter";
import { westernDigits } from "./draft";
import { NewParcelButton } from "./NewParcelButton";
import { changeParams } from "./panels";
import { pickupQrPath } from "./pickupQr";
import {
  bucket, filterHref, filters, shipmentFilter, shipmentQuery, shipmentSections, type Filter,
} from "./presentation";
import { BoardInfo, PickupTime } from "./PickupStatus";
import { inspection } from "./returns/strings";
import { shipmentPath, useShop } from "./shop";
import { words } from "./strings";

const shapes: Record<ReturnType<typeof bucket>, StateShape> = {
  noTakers: "stopped", problems: "stopped", refused: "stopped", returnAsked: "back", returning: "back",
  moving: "moving", collectedAtShop: "third", pickup: "empty", finding: "dashed",
  delivered: "done", returned: "closed", cancelled: "closed",
};

export function ShopList() {
  return <Suspense fallback={<Skeleton lines={6} />}><ListView /></Suspense>;
}

function ListView() {
  const { t, say, lang } = useLang();
  const router = useRouter();
  const { state, actor, shopId, allowed } = useShop();
  const params = useSearchParams();
  const options = useParcelOptions();
  const desktop = useDesktop();
  // On a phone, null means the merchant has not entered selection mode.
  const [checked, setChecked] = useState<string[] | null>(null);
  const filter = shipmentFilter(usePathname(), params.get("filter"));
  // Next publishes search params in a transition. Keep keystrokes synchronous
  // so an earlier render cannot overwrite a later character in Safari.
  const [query, setQuery] = useOptimistic(params.get("q") ?? "");
  useEffect(() => {
    function restore() {
      setChecked(null);
    }
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, []);
  const context = shipmentQuery(filter, query);
  // Older bookmarks opened a shipment in a panel beside the list.
  const legacyId = params.get("parcel");
  if (legacyId && /^ABU-\d+$/.test(legacyId)) redirect(shipmentPath(legacyId) + context);

  const parcels = (query ? searchLocalizedParcels(state, actor, query) : parcelsFor(state, actor))
    .filter(p => p.shopId === shopId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const choices: readonly Filter[] = filter === "returned" ? [...filters, "returned"] :
    !query && parcels.length <= 1 ? filters.filter(key => key === "all" || key === "returns" || key === filter) : filters;
  const boards = new Map(parcels.filter(isEditable)
    .map(p => [p.id, boardStatusFor(state, actor, p.id, options.now)]));
  const sections = shipmentSections(parcels, filter, query, null, boards);
  const editable = sections.flatMap(section => section.items).filter(isEditable);
  const selecting = editable.length > 1 && (desktop || checked !== null);
  const selected = selecting ? editable.filter(p => checked?.includes(p.id)) : [];
  const codes = editable.length === 1 ? editable : selected;

  function filterBy(key: Filter, search = query) {
    setChecked(null);
    startTransition(() => {
      setQuery(search);
      if (key === filter) changeParams({ q: search, parcel: null });
      else router.push(filterHref(key, search));
    });
  }

  function line(p: Parcel) {
    const board = boards.get(p.id);
    const key = bucket(p, board);
    const check = selecting && isEditable(p) ? {
      label: t(words.select, { id: p.id }), checked: checked?.includes(p.id) ?? false,
      onChange: (on: boolean) => setChecked(ids => on ? [...(ids ?? []), p.id] : (ids ?? []).filter(id => id !== p.id)),
    } : undefined;
    const row = parcelLine(p, { ...options, shop: true, check, href: shipmentPath(p.id) + context });
    const icon = <StateIcon shape={shapes[key]} label={t(words[key])} />;
    const fragile = p.fragile && <FragileNote />;
    if (board && (key === "finding" || key === "pickup" || key === "noTakers")) return {
      ...row, key: p.id, icon, priorityNote: true,
      note: <>{fragile}<BoardInfo board={board} /></>,
      meta: row.meta?.map(column => ({ ...column, phone: false })),
      endNote: p.pickupAt ? <PickupTime parcel={p} compact /> : undefined,
    };
    const update = p.history.findLast(event => event.update)?.update;
    const travelling = key === "collectedAtShop" || key === "moving" || p.status === "returning";
    const delay = travelling && update && ["running_late", "checkpoint", "road_closed"].includes(update.kind);
    const reason = p.hold && p.buyerReply.state !== "refused" && t(holdReason[p.hold.reason]);
    const received = p.returnedTo;
    return {
      ...row, key: p.id, icon,
      priorityNote: p.fragile,
      note: <>{fragile}{received ? formatBox(p, lang) : reason || (delay ? t(driverUpdateKind[update.kind]) :
        (travelling ? <HolderText parcel={p} shop /> : formatBox(p, lang)))}</>,
      tags: p.hold ? undefined : row.tags,
      ...(received && {
        end: <bdi>{t(words.received, { name: say(received.name) })}</bdi>,
        endNote: p.inspectionPending ? t(inspection.pending) : <When at={received.at} />,
      }),
    };
  }

  const groups: LineGroup[] = sections.map(({ key, items, startsClosed }) => ({
    key, icon: desktop && <StateIcon shape={shapes[key]} />, title: t(words[key]), count: items.length,
    startsClosed, lines: items.map(line),
  }));
  const filtered = !!query || filter !== "all";
  const empty = !filtered ? words.empty : !query && filter === "returns" ? words.noReturns :
    !query && filter === "problem" ? words.noAttention : words.noResults;

  return (
    <Workspace title={t(words.shipments)}
      actions={<>
        {selected.length > 0 && <Text role="status" className="me-auto">{t(words.selected, { count: selected.length })}</Text>}
        {codes.length > 0 && (
          <Button variant="secondary" icon={<Icon name="scan" />} href={pickupQrPath(codes.map(p => p.id))}>
            {t(codes.length === 1 ? words.showQr : words.showCodes)}
          </Button>
        )}
        {!desktop && editable.length > 1 && (
          <Button variant="quiet" onClick={() => setChecked(selecting ? null : [])}>
            {t(selecting ? common.cancel : words.choose)}
          </Button>
        )}
        {allowed("createParcel") && <NewParcelButton />}
      </>}
      bar={(filtered || parcels.length > 0) && <>
        {(query || parcels.length > 1) && (
          <div className="min-w-0 flex-1 lg:order-last lg:ms-auto lg:w-72 lg:flex-none">
            <SearchInput label={t(words.search)} placeholder={t(desktop ? words.searchBy : common.search)} value={query}
              onChange={event => filterBy(filter, westernDigits(event.currentTarget.value))} />
          </div>
        )}
        <ResponsiveFilter<Filter> label={t(words.filter)} value={filter}
          options={choices.map(value => ({ value, label: t(words[value]) }))}
          onChange={filterBy} />
      </>}>
      <GroupedList key={filter + Boolean(query)} label={t(words.shipments)} groups={groups} empty={
        <EmptyState title={t(empty)} action={filtered &&
          <Button variant="secondary" onClick={() => filterBy("all", "")}>{t(words.reset)}</Button>} />
      } />
    </Workspace>
  );
}
