import { useState } from "react";
import { ContactLinks, Money, ParcelStateIcon, PhoneLink, ShopStatusPill, WindowText } from "@/components";
import { screens, words as shared } from "@/components/strings";
import { balanceOf } from "@/domain";
import { contactText } from "@/domain/identity";
import { customersFor } from "@/domain/merchant";
import { formatDay, useLang } from "@/i18n";
import {
  Avatar, Button, Chips, EmptyState, List, ListRow, Ltr, PhoneNumber, Row, SearchInput, Stack, Text, Workspace,
} from "@/ui";
import { Icon } from "@/ui/icons";
import "@/ui/customers.css";
import { customers } from "./customers/strings";
import { westernDigits } from "./draft";
import { bucket } from "./presentation";
import { shipmentPath, useShop } from "./shop";
import { words } from "./strings";

const filters = { all: words.all, active: customers.active, repeat: customers.repeat };
type Filter = keyof typeof filters;

export function Customers() {
  const { state, actor } = useShop();
  const { t, lang, say } = useLang();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const groups = customersFor(state, actor, query);
  const rows = groups[filter];
  const dateLabel = t(filter === "active" ? customers.open : customers.latest);
  const empty = query.trim() ? words.noMatches : filter === "repeat" ? customers.noRepeat
    : filter === "active" ? customers.noActive : words.empty;

  return <Workspace title={t(screens.shopCustomers)} bar={<>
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
      <Button variant="secondary" onClick={() => { setQuery(""); setFilter("all"); }}>{t(words.reset)}</Button>} />
      : <div className="ui-customers">
        <div className="ui-customer-head" aria-hidden="true">
          <span>{t(customers.customer)}</span><span>{t(customers.town)}</span>
          <span>{t(words.shipments)}</span><span>{dateLabel}</span><span>{t(customers.status)}</span>
        </div>
        <List>{rows.map(({ key, latest, parcels }) => {
          const { buyer } = latest;
          const name = say(buyer.name);
          return <li key={key} className="ui-customer">
            <details>
              <summary>
                <Icon name="expand" />
                <span className="ui-customer-person">
                  <span aria-hidden="true"><Avatar name={name} size="large" /></span>
                  <span className="grid min-w-0">
                    <Text strong><bdi>{name}</bdi></Text>
                    <Text size="small" tone="muted"><PhoneNumber value={contactText(buyer)} /></Text>
                  </span>
                </span>
                <bdi className="ui-customer-town">{t(buyer.locality)}</bdi>
                <span className="ui-customer-total"><span>{t(words.shipments)} </span>{parcels.length}</span>
                <time dateTime={latest.createdAt}>
                  <span className="sr-only">{dateLabel} </span>{formatDay(latest.createdAt, lang)}
                </time>
                <span className="ui-customer-status">
                  <span aria-hidden="true"><ParcelStateIcon parcel={latest} /></span>{t(words[bucket(latest)])}
                </span>
              </summary>
              {(buyer.whatsapp || buyer.email) && <Row gap={2} className="p-3"><ContactLinks contact={buyer} /></Row>}
              <List>{parcels.map(p => {
                const { balanceAgorot } = balanceOf(p);
                return <ListRow key={p.id} href={shipmentPath(p.id)} title={<Ltr>{p.id}</Ltr>}
                  detail={<Stack gap={1}>
                    <bdi>{t(p.buyer.locality)}</bdi><WindowText window={p.window} />
                    {balanceAgorot > 0 && <span>{t(shared.balance)} <Money agorot={balanceAgorot} /></span>}
                  </Stack>}
                  trailing={<ShopStatusPill parcel={p} />} />;
              })}</List>
            </details>
            <PhoneLink phone={buyer.phone}>
              <span className="sr-only">{t(shared.call)} <bdi>{name}</bdi> <PhoneNumber value={buyer.phone ?? ""} /></span>
            </PhoneLink>
          </li>;
        })}</List>
      </div>}
  </Workspace>;
}
