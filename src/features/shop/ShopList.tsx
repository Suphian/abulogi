"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { HolderText, parcelLine, useParcelOptions, When } from "@/components";
import { useRun } from "@/data";
import { isEditable, parcelsFor, searchParcels, type Parcel } from "@/domain";
import { driverUpdateKind, errorText, holdReason, useLang } from "@/i18n";
import {
  Button, Chips, EmptyState, GroupedList, Notice, SearchInput, Skeleton,
  StateIcon, Workspace, type LineGroup, type StateShape,
} from "@/ui";
import { Icon } from "@/ui/icons";
import { changeParams, useParcelPanel } from "./panels";
import { active, bucket, filters, groups, pickupAvailable, type Filter } from "./presentation";
import { useShop } from "./shop";
import { Totals } from "./Totals";
import { words } from "./strings";

type Props = { view: "home" | "shipments" | "returns" };
const shapes: Record<ReturnType<typeof bucket>, StateShape> = {
  problems: "stopped", refused: "stopped", returnAsked: "back", returning: "back",
  moving: "moving", hub: "third", pickup: "empty", check: "dashed",
  delivered: "done", returned: "closed", cancelled: "closed",
};
const homeFilters: Filter[] = ["all", "problem", "moving", "waiting"];

export function ShopList(props: Props) {
  return <Suspense fallback={<Skeleton lines={6} />}><ListView {...props} /></Suspense>;
}

function ListView({ view }: Props) {
  const { t } = useLang();
  const { state, actor, shopId, allowed } = useShop();
  const { side, params, select } = useParcelPanel();
  const options = useParcelOptions();
  const run = useRun();
  const [checked, setChecked] = useState<string[]>([]);
  const [error, setError] = useState<string>();
  const home = view === "home";
  const returns = view === "returns";
  const shipments = view === "shipments";
  const choices = home ? homeFilters : filters;
  const filter = choices.find(key => key === params.get("filter")) ?? "all";
  const query = shipments ? params.get("q") ?? "" : "";
  const search = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (search.current && search.current.value !== query) search.current.value = query;
  }, [query]);
  const parcels = (query ? searchParcels(state, actor, query) : parcelsFor(state, actor))
    .filter(p => p.shopId === shopId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const order = returns ? ["returnAsked", "returning", "returned"] as const :
    home && filter === "all" ? active : groups[filter];
  const canCheck = shipments && allowed("requestPickup");
  const selected = parcels.filter(p => checked.includes(p.id) && pickupAvailable(p));

  function requestPickup() {
    const result = run({ type: "requestPickup", parcelIds: selected.map(p => p.id) }, { success: words.requested });
    if (!result.ok) return setError(t(errorText[result.error.code]));
    setError(undefined);
    setChecked([]);
  }

  function filterBy(changes: Record<string, string | null>) {
    changeParams({ ...changes, parcel: null });
    setChecked([]);
    setError(undefined);
  }

  function line(p: Parcel) {
    const check = canCheck && pickupAvailable(p) ? {
      label: t(words.select, { id: p.id }), checked: checked.includes(p.id),
      onChange: (on: boolean) => setChecked(ids => on ? [...ids, p.id] : ids.filter(id => id !== p.id)),
    } : undefined;
    const row = parcelLine(p, { ...options, shop: true, check, ...select(p.id) });
    const update = p.history.findLast(event => event.update)?.update;
    const travelling = bucket(p) === "moving" || p.status === "returning";
    const delay = travelling && update && ["running_late", "checkpoint", "road_closed"].includes(update.kind);
    const requested = isEditable(p) && p.pickupRequested;
    const reason = p.hold && t(holdReason[p.hold.reason]);
    const received = p.returnedTo;
    return {
      ...row, key: p.id,
      note: received ? <bdi>{p.buyer.name}</bdi> : reason || (delay ? t(driverUpdateKind[update.kind]) :
        requested ? t(words.requested) : travelling ? <HolderText parcel={p} shop /> : <bdi>{p.buyer.name}</bdi>),
      tags: reason ? undefined : row.tags,
      ...(received && {
        end: <bdi>{t(words.received, { name: received.name })}</bdi>, endNote: <When at={received.at} />,
      }),
    };
  }

  const sections: LineGroup[] = order.flatMap(key => {
    const items = parcels.filter(p => bucket(p) === key);
    if (!items.length) return [];
    return [{
      key, icon: <StateIcon shape={shapes[key]} />, title: t(words[key]), count: items.length,
      lines: items.map(line),
    }];
  });
  const filtered = !!query || filter !== "all";
  const empty = returns ? words.noReturns : filtered ? words.noResults : home ? words.quiet : words.empty;

  return (
    <Workspace title={t(words[view])} side={side}
      actions={canCheck && selected.length > 0 ? (
        <Button onClick={requestPickup} aria-label={t(words.requestPickup)}>
          {t(words.requestPickup)} <span>{selected.length}</span>
        </Button>
      ) : !returns && allowed("createParcel") && (
        <Button href="/shop/new" icon={<Icon name="add" />}>{t(words.newParcel)}</Button>
      )}
      bar={!returns && <>
        {shipments && (
          <div className="w-full lg:order-last lg:ms-auto lg:w-64">
            <SearchInput ref={search} label={t(words.search)} placeholder={t(words.searchBy)} defaultValue={query}
              onChange={event => filterBy({ q: event.currentTarget.value })} />
          </div>
        )}
        <Chips<Filter> label={t(words.filter)} value={filter}
          options={choices.map(value => ({ value, label: t(home && value === "problem" ? words.attention : words[value]) }))}
          onChange={key => filterBy({ filter: key === "all" ? null : key })} />
      </>}>
      {error && <Notice tone="bad" title={error} />}
      <GroupedList label={t(words[view])} groups={sections} empty={
        <EmptyState title={t(empty)} action={filtered
          ? <Button variant="secondary" onClick={() => filterBy({ q: null, filter: null })}>{t(words.reset)}</Button>
          : !shipments && <Button href="/shop/shipments" variant="secondary">{t(words.shipments)}</Button>} />
      } />
      {home && <Totals home />}
    </Workspace>
  );
}
