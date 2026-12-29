"use client";

import { useState } from "react";
import { SimulatedNote, When } from "@/components";
import { words } from "@/components/strings";
import { auditFor, type User } from "@/domain";
import { contactFields, phoneMatches } from "@/domain/phone";
import { carryWords, errorText, role, userStatus } from "@/i18n";
import {
  Avatar, Button, Chips, Divider, EmptyState, Facts, GroupedList, Ltr, PhoneNumber, Row, SearchInput,
  Select, Stack, Text, Timeline,
} from "@/ui";
import { Icon } from "@/ui/icons";
import { AccessForm, PhoneForm } from "./AccessForm";
import { change, Disclosure, Missing, Office, useAction, useOffice } from "./common";
import { expiring, matches } from "./helpers";
import { OfficeWorkspace as Workspace } from "./OfficeWorkspace";
import { accessEvents, w } from "./strings";
import { words as vehicleWords } from "./vehicle/strings";
import { VehicleForm, VehicleText } from "./vehicle/VehicleForm";

export function UsersScreen() {
  return <Office roles={["admin", "owner"]}><People /></Office>;
}

function useScope() {
  const { shops, state, t } = useOffice();
  return (user: User) => {
    const shop = shops.find(s => s.id === user.shopId);
    const areas = state.areas.filter(a => user.areaIds?.includes(a.id));
    return [shop && t(shop.name), (user.roles.includes("dispatcher") || user.roles.includes("driver")) &&
      (areas.length ? areas.map(a => t(a.name)).join(t(w.separator)) : t(w.allAreas))].filter(Boolean).join(t(w.separator));
  };
}

function People() {
  const { t, now, self, users, allowed, panel, params } = useOffice();
  const scope = useScope();
  const [query, setQuery] = useState("");
  const status = params.get("status") ?? "";
  const grant = params.get("role") ?? "";
  const id = params.get("user");
  const edit = params.get("edit");
  const person = users.find(user => user.id === id);
  const close = () => change({ user: null, edit: null }, true);
  const back = () => change({ edit: null }, true);
  const side = id === "new" && allowed("inviteUser") ? panel("new", t(w.invite), <AccessForm close={close} />, close)
    : id === null ? undefined : !person ? panel(id, t(w.people), <Missing />, close)
    : edit === "roles" && allowed("changeRoles") && person.id !== self.id ? panel(id + edit, t(w.changeRoles), <AccessForm person={person} close={back} />, back)
    : edit === "phone" && allowed("changePhone") ? panel(id + edit, t(w.changePhone), <PhoneForm person={person} close={back} />, back)
    : edit === "vehicle" && allowed("setVehicle") && person.roles.includes("driver")
      ? panel(id + edit, t(vehicleWords.change), <VehicleForm person={person} close={back} />, back)
    : panel(id, t(person.name), <Profile person={person} />, close);
  const filtered = !!(status || query || grant);
  const expired = (user: User) => !!user.inviteExpiresAt && Date.parse(user.inviteExpiresAt) <= now.getTime();
  const urgent = users.some(u => u.status === "invited" && (expiring(u, now) || expired(u)));
  const order: User["status"][] = urgent ? ["invited", "active", "suspended"] : ["active", "invited", "suspended"];
  if (users.some(u => u.status === "pending")) order.unshift("pending");
  order.push("declined");
  const groups = order.flatMap(key => {
    if (status && status !== key && status !== "expiring") return [];
    const lines = users.filter(u => u.status === key && (status !== "expiring" || expiring(u, now)) &&
      (!grant || u.roles.some(r => r === grant)) && (matches(query, u.name.en, u.name.ar, u.email, u.phone, scope(u),
        ...u.roles.map(r => t(role[r]))) || phoneMatches(query, u.phone, u.whatsapp))).map(u => ({
      key: u.id, icon: <Avatar size="small" name={t(u.name)} />, title: t(u.name),
      note: u.roles.map(r => t(role[r])).join(t(w.separator)),
      meta: scope(u) ? [{ key: "scope", value: scope(u), width: 205, phone: true }] : [],
      end: u.phone ? <PhoneNumber value={contactFields(u).phone} /> : <Ltr className="hidden lg:inline">{u.email}</Ltr>,
      endNote: expired(u) ? t(w.expired) : expiring(u, now) ? t(w.expiresSoon) : null,
      selected: id === u.id, onSelect: () => change({ user: u.id, edit: null }),
    }));
    return lines.length ? [{
      key, title: t(userStatus[key]), count: lines.length, lines,
      startsClosed: !filtered && key !== order[0] && person?.status !== key,
    }] : [];
  });
  return <Workspace title={t(w.people)} side={side}
    actions={!side && allowed("inviteUser") && <Button icon={<Icon name="add" />} onClick={() => change({ user: "new" })}>{t(w.invite)}</Button>}
    bar={<>
      <Chips label={t(w.status)} value={status} onChange={status => change({ status, user: null, edit: null })}
        options={[{ value: "", label: t(w.all) }, ...Object.entries(userStatus)
            .filter(([value]) => value === status || users.some(u => u.status === value)).map(([value, text]) => ({ value, label: t(text) })),
          ...(status === "expiring" ? [{ value: "expiring", label: t(w.expiring) }] : [])]} />
      <div className="ms-auto flex w-full min-w-0 gap-2 lg:max-w-md lg:flex-1">
        <div className="min-w-0 flex-1"><Select aria-label={t(w.roles)} value={grant}
          onChange={e => change({ role: e.currentTarget.value })} options={[{ value: "", label: t(w.roles) },
            ...Object.entries(role).map(([value, text]) => ({ value, label: t(text) }))]} /></div>
        <div className="min-w-0 flex-1"><SearchInput label={t(w.search)} placeholder={t(w.search)}
          value={query} onChange={e => setQuery(e.currentTarget.value)} /></div>
      </div>
    </>}>
    <GroupedList key={filtered ? "results" : order[0]} label={t(w.people)} groups={groups}
      empty={<EmptyState title={t(w.none)} action={<Button variant="secondary" onClick={() => {
        change({ role: null, status: null }); setQuery("");
      }}>{t(w.clear)}</Button>} />} />
  </Workspace>;
}

// The log keeps a phone and a different WhatsApp number together.
const numbers = (saved = "") => saved.split("/").map(value => <PhoneNumber key={value} value={value} />);

function Profile({ person }: { person: User }) {
  const { t, self, users, allowed, state, actor, now, say } = useOffice();
  const { submit, feedback, done } = useAction();
  const scope = useScope();
  const { phone, whatsapp } = contactFields(person);
  const userId = person.id;
  const own = userId === self.id;
  const applicant = person.status === "pending" || person.status === "declined";
  const lastOwner = person.status === "active" && person.roles.includes("owner") &&
    !users.some(u => u.id !== person.id && u.status === "active" && u.roles.includes("owner"));
  const history = auditFor(state, actor).filter(entry => entry.subject.kind === "user" && entry.subject.id === userId &&
    Object.hasOwn(accessEvents, entry.action)).slice(-10).reverse();
  return <>
    <Row><Avatar name={t(person.name)} /><Text strong>{t(userStatus[person.status])}</Text>
      {done && <Icon name="verified" play label={t(w.saved)} />}</Row>
    <Facts items={[
      { key: "roles", label: t(w.roles), value: person.roles.map(r => t(role[r])).join(t(w.separator)) },
      ...(scope(person) ? [{ key: "scope", label: t(w.scope), value: scope(person) }] : []),
      ...(person.roles.includes("driver") ? [{ key: "vehicle", label: t(carryWords.vehicle), value: <VehicleText vehicle={person.vehicle} /> }] : []),
      ...(person.roles.includes("driver") && person.maxStops != null ? [{ key: "limit", label: t(w.limit), value: person.maxStops }] : []),
      ...(person.email ? [{ key: "email", label: t(w.email), value: <Ltr>{person.email}</Ltr> }] : []),
      ...(phone ? [{ key: "phone", label: t(w.phone), value: <PhoneNumber value={phone} /> }] : []),
      ...(whatsapp ? [{ key: "whatsapp", label: t(words.whatsappName), value: <PhoneNumber value={whatsapp} /> }] : []),
      ...(person.inviteExpiresAt ? [{ key: "expires", label: t(Date.parse(person.inviteExpiresAt) <= now.getTime() ? w.expired : w.expires),
        value: <When at={person.inviteExpiresAt} /> }] : []),
    ]} />
    {feedback}
    {own && <Text tone="muted">{t(errorText.own_access)}</Text>}
    {!own && lastOwner && <Text tone="muted">{t(errorText.last_owner)}</Text>}
    {applicant && allowed("approveDriver") &&
      <Button onClick={() => submit({ type: "approveDriver", userId }, { success: accessEvents.approveDriver })}>{t(w.approveDriver)}</Button>}
    {person.status === "pending" && allowed("declineDriver") && <Button variant="secondary"
      onClick={() => submit({ type: "declineDriver", userId }, { success: accessEvents.declineDriver })}>{t(w.declineDriver)}</Button>}
    {person.status === "invited" && allowed("resendInvite") && <>
      <Button onClick={() => submit({ type: "resendInvite", userId }, { success: accessEvents.resendInvite })}>{t(w.resend)}</Button>
      <SimulatedNote>{t(w.simulatedMessages)}</SimulatedNote>
    </>}
    {!own && person.status === "suspended" && allowed("reactivateUser") &&
      <Button onClick={() => submit({ type: "reactivateUser", userId })}>{t(w.reactivate)}</Button>}
    {!own && !applicant && allowed("changeRoles") && <Button variant="secondary" onClick={() => change({ edit: "roles" })}>{t(w.changeRoles)}</Button>}
    {!applicant && allowed("changePhone") && <Button variant="secondary" onClick={() => change({ edit: "phone" })}>{t(w.changePhone)}</Button>}
    {!applicant && person.roles.includes("driver") && allowed("setVehicle") &&
      <Button variant="secondary" onClick={() => change({ edit: "vehicle" })}>{t(vehicleWords.change)}</Button>}
    {!own && !lastOwner && person.status === "active" && allowed("suspendUser") &&
      <Button variant="quiet" onClick={() => submit({ type: "suspendUser", userId })}>{t(w.suspend)}</Button>}
    <Divider />
    <Disclosure title={t(w.devices)}>
      {person.sessions.length === 0 && <Text tone="muted">{t(w.noDevices)}</Text>}
      {person.sessions.map(session => <Row key={session.id} className="justify-between">
        <Stack gap={1}><Text>{say(session.device)}</Text><Text tone="muted"><When at={session.lastSeenAt} /></Text></Stack>
        {allowed("signOutDevice") && <Button variant="secondary"
          onClick={() => submit({ type: "signOutDevice", userId, sessionId: session.id })}>{t(w.signOut)}</Button>}
      </Row>)}
      {!!person.sessions.length && allowed("signOutEverywhere") && <Button variant="secondary"
        onClick={() => submit({ type: "signOutEverywhere", userId })}>{t(w.signOutAll)}</Button>}
    </Disclosure>
    <Disclosure title={t(w.recent)}>
      {history.length ? <Timeline items={history.map(entry => {
        const by = users.find(u => u.id === entry.by);
        return { title: t(accessEvents[entry.action as keyof typeof accessEvents]), time: <When at={entry.at} />,
          detail: <Row>{by ? t(by.name) : <Ltr>{entry.by}</Ltr>}
            {entry.action === "changePhone" && <>{numbers(entry.before)}<Icon name="forward" />{numbers(entry.after)}</>}
          </Row> };
      })} /> : <Text tone="muted">{t(w.noHistory)}</Text>}
    </Disclosure>
  </>;
}
