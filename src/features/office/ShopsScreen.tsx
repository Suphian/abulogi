"use client";

import { useState } from "react";
import { WhatsAppField } from "@/components";
import type { Shop } from "@/domain";
import { sayText } from "@/domain/demoText";
import { contactFields, mobile, phoneMatches, whatsappFor } from "@/domain/phone";
import { hasPayoutAccount } from "@/domain/signup";
import { shopUrl } from "@/features/people/links";
import { userStatus, useStoredField } from "@/i18n";
import { Button, Chips, EmptyState, Field, GroupedList, Ltr, PhoneInput, PhoneNumber, SearchInput, Select, Stack, StateIcon, TextInput } from "@/ui";
import { Icon } from "@/ui/icons";
import { change, Disclosure, Missing, Names, NumericInput, Office, Save, useAction, useOffice } from "./common";
import { matches, names, value } from "./helpers";
import { OfficeWorkspace as Workspace } from "./OfficeWorkspace";
import { w } from "./strings";

export function ShopsScreen() {
  return <Office roles={["admin", "owner"]}><Shops /></Office>;
}

function Shops() {
  const { t, shops, params, panel, allowed, say } = useOffice();
  const [query, setQuery] = useState("");
  const status = params.get("status") ?? "";
  const id = params.get("shop");
  const shop = shops.find(s => s.id === id);
  const close = () => change({ shop: null }, true);
  const side = id !== null && allowed("saveShop") ? panel(id, shop ? t(shop.name) : t(id === "new" ? w.addShop : w.shop),
    shop || id === "new" ? <ShopForm shop={shop} close={close} /> : <Missing />, close) : undefined;
  const filtered = !!(query || status);
  const groups = (["active", "suspended"] as const).flatMap(key => {
    if (status && status !== key) return [];
    const lines = shops.filter(s => s.status === key && (matches(query, s.name.ar, s.name.en, s.phone, s.address.ar, s.address.en,
      sayText(s.contactName, "en"), sayText(s.contactName, "ar"), s.payoutAccount.last4,
      sayText(s.payoutAccount.bank, "en"), sayText(s.payoutAccount.bank, "ar")) || phoneMatches(query, s.phone, s.whatsapp))).map(s => ({
      key: s.id, title: t(s.name), note: <bdi>{say(s.contactName)}</bdi>,
      icon: <StateIcon shape={key === "active" ? "done" : "closed"} />,
      meta: [{ key: "phone", value: <PhoneNumber value={contactFields(s).phone} />, width: 140, phone: true },
        { key: "address", value: t(s.address), width: 165 }],
      endNote: hasPayoutAccount(s) ? <bdi>{say(s.payoutAccount.bank)}</bdi> : t(w.noBank), end: <Ltr>{s.payoutAccount.last4}</Ltr>,
      selected: s.id === id, href: shopUrl(s.id),
    }));
    return lines.length ? [{
      key, title: t(userStatus[key]), count: lines.length, lines,
      startsClosed: !filtered && key === "suspended" && shop?.status !== key && shops.some(s => s.status === "active"),
    }] : [];
  });
  return <Workspace title={t(w.shops)} side={side}
    actions={!side && allowed("saveShop") && <Button icon={<Icon name="add" />} onClick={() => change({ shop: "new" })}>{t(w.addShop)}</Button>}
    bar={<>
      <Chips label={t(w.status)} value={status} onChange={status => change({ status, shop: null })}
        options={[{ value: "", label: t(w.all) }, { value: "active", label: t(w.active) }, { value: "suspended", label: t(userStatus.suspended) }]} />
      <div className="w-full max-w-sm lg:ms-auto lg:w-56">
        <SearchInput label={t(w.search)} placeholder={t(w.search)} value={query} onChange={e => setQuery(e.currentTarget.value)} />
      </div>
    </>}>
    <GroupedList key={filtered ? "results" : "all"} label={t(w.shops)} groups={groups} empty={<EmptyState title={t(shops.length ? w.none : w.noShops)}
      action={!!shops.length && <Button variant="secondary" onClick={() => { setQuery(""); change({ status: null }); }}>{t(w.clear)}</Button>} />} />
  </Workspace>;
}

export function ShopForm({ shop, close }: { shop?: Shop; close: () => void }) {
  const { t } = useOffice();
  const { input: bankInput, raw: bank } = useStoredField(shop?.payoutAccount.bank);
  const { input: contactInput, raw: contactName } = useStoredField(shop?.contactName);
  const { submit, feedback, pending } = useAction();
  const numbers = contactFields(shop ?? {});
  // A shop that signed up adds these itself. Staff can still save its other details.
  const needsBank = !shop || hasPayoutAccount(shop);
  return <><form onSubmit={event => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const last4 = value(data, "last4");
    const phone = value(data, "phone");
    const whatsapp = value(data, "whatsapp");
    submit({ type: "saveShop", shop: {
      id: shop?.id, name: names(data), address: names(data, "address"), contactName, phone, whatsapp,
      at: shop?.at, status: value(data, "status") === "active" ? "active" : "suspended", payoutAccount: { bank, last4 },
    } }, {
      verify: bank !== shop?.payoutAccount.bank || last4 !== shop?.payoutAccount.last4 ||
        mobile(phone) !== mobile(shop?.phone ?? "") || whatsappFor({ phone, whatsapp }) !== whatsappFor(shop ?? {}),
      after: close,
    });
  }}>
    <Stack>
      <Names value={shop?.name} />
      <Field label={t(w.contact)}><TextInput required name="contact" dir="auto" {...contactInput} /></Field>
      <Field label={t(w.phone)}><PhoneInput required name="phone" defaultValue={numbers.phone} /></Field>
      <WhatsAppField defaultValue={numbers.whatsapp} />
      <Names value={shop?.address} field="address" en={w.addressEn} ar={w.addressAr} />
      <Field label={t(w.status)}><Select name="status" defaultValue={shop?.status}
        options={["active", "suspended"].map(value => ({ value, label: t(value === "active" ? w.active : userStatus.suspended) }))} /></Field>
      <Disclosure title={t(w.account)} open={!shop}>
        <Field label={t(w.bank)}><TextInput required={needsBank} name="bank" dir="auto" {...bankInput} /></Field>
        <Field label={t(w.last4)}><NumericInput required={needsBank} name="last4" minLength={4} maxLength={4} defaultValue={shop?.payoutAccount.last4} /></Field>
      </Disclosure>
      <Save secondary={pending} />
    </Stack>
  </form>{feedback}</>;
}
