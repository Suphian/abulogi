"use client";

import { redirect, usePathname, useRouter, useSearchParams } from "next/navigation";
import { startTransition, Suspense, useEffect, useOptimistic, useState } from "react";
import { HolderText, parcelLine, useParcelOptions, When } from "@/components";
import { useRun } from "@/data";
import { isEditable, parcelsFor, type ErrorCode, type Parcel } from "@/domain";
import { driverUpdateKind, errorText, holdReason, searchLocalizedParcels, useLang } from "@/i18n";
import {
  Button, Chips, EmptyState, GroupedList, Notice, SearchInput, Skeleton,
  StateIcon, Workspace, type LineGroup, type StateShape,
} from "@/ui";
import { Icon } from "@/ui/icons";
import { westernDigits } from "./draft";
import { NewParcelButton } from "./NewParcelButton";
import { changeParams } from "./panels";
import { pickupQrPath } from "./pickupQr";
import {
  bucket, filterHref, filters, pickupAvailable, shipmentFilter, shipmentQuery, shipmentSections, type Filter,
} from "./presentation";
import { inspection } from "./returns/strings";
import { shipmentPath, useShop } from "./shop";
import { words } from "./strings";

const shapes: Record<ReturnType<typeof bucket>, StateShape> = {
  problems: "stopped", refused: "stopped", returnAsked: "back", returning: "back",
  moving: "moving", hub: "third", pickup: "empty", check: "dashed",
  delivered: "done", returned: "closed", cancelled: "closed",
};

export function ShopList() {
  return <Suspense fallback={<Skeleton lines={6} />}><ListView /></Suspense>;
}

function ListView() {
  const { t, say } = useLang();
  const router = useRouter();
  const { state, actor, shopId, allowed } = useShop();
  const params = useSearchParams();
  const options = useParcelOptions();
  const run = useRun();
  const [checked, setChecked] = useState<string[]>([]);
  const [error, setError] = useState<ErrorCode>();
  const filter = shipmentFilter(usePathname(), params.get("filter"));
  // Next publishes search params in a transition. Keep keystrokes synchronous
  // so an earlier render cannot overwrite a later character in Safari.
  const [query, setQuery] = useOptimistic(params.get("q") ?? "");
  useEffect(() => {
    function restore() {
      setChecked([]);
      setError(undefined);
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
  const sections = shipmentSections(parcels, filter, query, null);
  const canCheck = allowed("requestPickup");
  const editable = sections.flatMap(section => section.items).filter(isEditable);
  const selected = editable.filter(p => checked.includes(p.id));
  // With a single pickup already requested, go straight to its code.
  const codes = editable.length === 1 && editable[0].pickupRequested ? editable : selected;
  const toRequest = selected.filter(pickupAvailable);

  function requestPickup() {
    const result = run({ type: "requestPickup", parcelIds: toRequest.map(p => p.id) }, { success: words.requested });
    if (!result.ok) return setError(result.error.code);
    setError(undefined);
    setChecked([]);
  }

  function filterBy(key: Filter, search = query) {
    startTransition(() => {
      setQuery(search);
      if (key === filter) changeParams({ q: search, parcel: null });
      else router.push(filterHref(key, search));
    });
    setChecked([]);
    setError(undefined);
  }

  function line(p: Parcel) {
    const check = canCheck && isEditable(p) && (editable.length > 1 || pickupAvailable(p)) ? {
      label: t(words.select, { id: p.id }), checked: checked.includes(p.id),
      onChange: (on: boolean) => setChecked(ids => on ? [...ids, p.id] : ids.filter(id => id !== p.id)),
    } : undefined;
    const row = parcelLine(p, { ...options, shop: true, check, href: shipmentPath(p.id) + context });
    const update = p.history.findLast(event => event.update)?.update;
    const travelling = bucket(p) === "moving" || p.status === "returning";
    const delay = travelling && update && ["running_late", "checkpoint", "road_closed"].includes(update.kind);
    const pickup = isEditable(p) && t(p.pickupRequested ? words.requested : words.notRequested);
    const reason = p.hold && p.buyerReply.state !== "refused" && t(holdReason[p.hold.reason]);
    const received = p.returnedTo;
    return {
      ...row, key: p.id,
      note: received ? <bdi>{say(p.buyer.name)}</bdi> : reason || (delay ? t(driverUpdateKind[update.kind]) :
        pickup || (travelling ? <HolderText parcel={p} shop /> : <bdi>{say(p.buyer.name)}</bdi>)),
      tags: p.hold ? undefined : row.tags,
      ...(received && {
        end: <bdi>{t(words.received, { name: say(received.name) })}</bdi>,
        endNote: p.inspectionPending ? t(inspection.pending) : <When at={received.at} />,
      }),
    };
  }

  const groups: LineGroup[] = sections.map(({ key, items, startsClosed }) => ({
    key, icon: <StateIcon shape={shapes[key]} />, title: t(words[key]), count: items.length,
    startsClosed, lines: items.map(line),
  }));
  const filtered = !!query || filter !== "all";
  const empty = !filtered ? words.empty : !query && filter === "returns" ? words.noReturns :
    !query && filter === "problem" ? words.noAttention : words.noResults;

  return (
    <Workspace title={selected.length ? t(words.selected, { count: selected.length }) : t(words.shipments)}
      actions={<>
        {canCheck && codes.length > 0 && (
          <Button variant="secondary" icon={<Icon name="scan" />} href={pickupQrPath(codes.map(p => p.id))}>
            {t(codes.length === 1 ? words.showQr : words.showCodes)}
          </Button>
        )}
        {allowed("createParcel") && <NewParcelButton />}
      </>}
      bar={(filtered || parcels.length > 0) && <>
        {canCheck && toRequest.length > 0 && (
          <Button variant="secondary" onClick={requestPickup}>
            {t(words.requestPickup)}{toRequest.length !== selected.length && <> ({toRequest.length})</>}
          </Button>
        )}
        {(query || parcels.length > 1) && (
          <div className="w-full lg:order-last lg:ms-auto lg:w-72">
            <SearchInput label={t(words.search)} placeholder={t(words.searchBy)} value={query}
              onChange={event => filterBy(filter, westernDigits(event.currentTarget.value))} />
          </div>
        )}
        <Chips<Filter> label={t(words.filter)} value={filter}
          options={choices.map(value => ({ value, label: t(words[value]) }))}
          onChange={filterBy} />
      </>}>
      {error && <Notice tone="bad" title={t(errorText[error])} />}
      <GroupedList key={filter + Boolean(query)} label={t(words.shipments)} groups={groups} empty={
        <EmptyState title={t(empty)} action={filtered &&
          <Button variant="secondary" onClick={() => filterBy("all", "")}>{t(words.reset)}</Button>} />
      } />
    </Workspace>
  );
}
