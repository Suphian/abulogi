import { useState } from "react";
import {
  ConfirmDialog, ContactLinks, MapLink, Money, ParcelStateIcon, PhoneLink, ShopStatusPill, WindowText,
} from "@/components";
import { screens, words as shared } from "@/components/strings";
import { useRun } from "@/data";
import { balanceOf, type AppState, type Customer, type Id } from "@/domain";
import { contactText } from "@/domain/identity";
import { customersFor } from "@/domain/merchant";
import { formatDay, useLang } from "@/i18n";
import {
  Avatar, Button, Chips, EmptyState, List, ListRow, Ltr, PhoneNumber, Row, SearchInput, Stack, Text, Workspace,
} from "@/ui";
import { Icon } from "@/ui/icons";
import "@/ui/customers.css";
import { CustomerDialog } from "./customers/CustomerDialog";
import { customers } from "./customers/strings";
import { westernDigits } from "./draft";
import { bucket } from "./presentation";
import { shipmentPath, useShop } from "./shop";
import { words } from "./strings";

const filters = { all: words.all, active: customers.active, repeat: customers.repeat };
type Filter = keyof typeof filters;

export function Customers() {
  const { state, actor, allowed } = useShop();
  const { t, lang, say } = useLang();
  const run = useRun();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [opened, setOpened] = useState<readonly Id[]>([]);
  const [editing, setEditing] = useState<Customer | null>(); // null adds someone new
  const [removing, setRemoving] = useState<Customer>();
  const groups = customersFor(state, actor, query);
  const rows = groups[filter];
  const dateLabel = t(filter === "active" ? customers.open : customers.latest);
  const empty = query.trim() ? words.noMatches : filter === "repeat" ? customers.noRepeat
    : filter === "active" ? customers.noActive : customers.none;
  const canSave = allowed("saveCustomer");

  function showAll() {
    setQuery("");
    setFilter("all");
  }

  function toggle(id: Id, on: boolean) {
    setOpened(ids => on === ids.includes(id) ? ids : on ? [...ids, id] : ids.filter(other => other !== id));
  }

  function finish(saved: Customer, next: AppState) {
    setEditing(undefined);
    toggle(saved.id, true);
    // With their new name or number they may no longer match what was searched for.
    if (!customersFor(next, actor, query)[filter].some(({ customer }) => customer.id === saved.id)) showAll();
  }

  return <Workspace title={t(screens.shopCustomers)}
    actions={canSave && <Button icon={<Icon name="add" />} onClick={() => setEditing(null)}>{t(customers.add)}</Button>} bar={<>
    <div className="w-full lg:order-last lg:ms-auto lg:w-80">
      <SearchInput label={t(customers.search)} placeholder={t(customers.searchBy)} value={query}
        onChange={e => setQuery(westernDigits(e.currentTarget.value))} />
    </div>
    <Chips<Filter> label={t(customers.filter)} value={filter} onChange={setFilter}
      options={(Object.keys(filters) as Filter[]).map(value => ({
        value, label: <>{t(filters[value])} <span className="ui-count">{groups[value].length}</span></>,
      }))} />
  </>}>
    <span role="status" className="sr-only">{t(screens.shopCustomers)} {rows.length}</span>
    {!rows.length ? <EmptyState title={t(empty)} action={(query || filter !== "all") &&
      <Button variant="secondary" onClick={showAll}>{t(words.reset)}</Button>} />
      : <div className="ui-customers">
        <div className="ui-customer-head" aria-hidden="true">
          <span>{t(customers.customer)}</span><span>{t(customers.location)}</span>
          <span>{t(words.shipments)}</span><span>{dateLabel}</span><span>{t(customers.status)}</span>
        </div>
        <List>{rows.map(({ customer, latest, parcels }) => {
          const { id, locality, landmark, mapPin } = customer;
          const name = say(customer.name);
          return <li key={id} className="ui-customer">
            <details open={opened.includes(id)} onToggle={event => toggle(id, event.currentTarget.open)}>
              <summary>
                <Icon name="expand" />
                <span className="ui-customer-person">
                  <span aria-hidden="true"><Avatar name={name} size="large" /></span>
                  <span className="grid min-w-0">
                    <Text strong><bdi>{name}</bdi></Text>
                    <Text size="small" tone="muted"><PhoneNumber value={contactText(customer)} /></Text>
                  </span>
                </span>
                <bdi className="ui-customer-town">{locality && t(locality)}</bdi>
                <span className="ui-customer-total"><span>{t(words.shipments)} </span>{parcels.length}</span>
                {latest && <>
                  <time dateTime={latest.createdAt}>
                    <span className="sr-only">{dateLabel} </span>{formatDay(latest.createdAt, lang)}
                  </time>
                  <span className="ui-customer-status">
                    <span aria-hidden="true"><ParcelStateIcon parcel={latest} /></span>{t(words[bucket(latest)])}
                  </span>
                </>}
              </summary>
              {opened.includes(id) && <>
                <Stack gap={3} className="ui-customer-open">
                  {(landmark || mapPin) && <Row gap={2}>
                    {landmark && <bdi>{say(landmark)}</bdi>}{mapPin && <MapLink compact pin={mapPin} />}
                  </Row>}
                  {(customer.whatsapp || customer.email) && <Row gap={2}><ContactLinks contact={customer} /></Row>}
                  {canSave && <Row gap={2}>
                    <Button variant="secondary" icon={<Icon name="add" />}
                      href={"/shop/new?customer=" + encodeURIComponent(id)}>{t(words.newParcel)}</Button>
                    <Button variant="secondary" onClick={() => setEditing(customer)}>{t(words.edit)}</Button>
                    <Button variant="quiet" onClick={() => setRemoving(customer)}>{t(customers.remove)}</Button>
                  </Row>}
                </Stack>
                <List>{parcels.map(p => {
                  const { balanceAgorot } = balanceOf(p);
                  return <ListRow key={p.id} href={shipmentPath(p.id)} title={<Ltr>{p.id}</Ltr>}
                    detail={<Stack gap={1}>
                      <bdi>{t(p.buyer.locality)}</bdi><WindowText window={p.window} />
                      {balanceAgorot > 0 && <span>{t(shared.balance)} <Money agorot={balanceAgorot} /></span>}
                    </Stack>}
                    trailing={<ShopStatusPill parcel={p} />} />;
                })}</List>
              </>}
            </details>
            <PhoneLink phone={customer.phone}>
              <span className="sr-only">{t(shared.call)} <bdi>{name}</bdi> <PhoneNumber value={customer.phone ?? ""} /></span>
            </PhoneLink>
          </li>;
        })}</List>
      </div>}
    {editing !== undefined &&
      <CustomerDialog customer={editing ?? undefined} onClose={() => setEditing(undefined)} onSaved={finish} />}
    <ConfirmDialog open={!!removing} danger title={t(customers.removeName, { name: say(removing?.name ?? "") })}
      confirmLabel={t(customers.remove)} onClose={() => setRemoving(undefined)} onConfirm={() => {
        if (removing) run({ type: "removeCustomer", customerId: removing.id }, { success: customers.removed });
        setRemoving(undefined);
      }}>
      <Text as="p">{t(customers.parcelsStay)}</Text>
    </ConfirmDialog>
  </Workspace>;
}
