import { dispatchScope, mayActOn } from "./access";
import { dayOf, isDay, isTime, timeOf } from "./rules";
import type {
  AppState, AuditEntry, Command, DeliveryWindow, DomainError, Env, ErrorCode, Message,
  Parcel, ParcelEvent, ParcelEventType, ParcelStatus, User,
} from "./types";

export type Handlers = {
  [K in Command["type"]]: (ctx: Context, command: Extract<Command, { type: K }>) => void;
};

export class RuleError extends Error {
  constructor(readonly detail: DomainError) { super(detail.code); }
}

export function fail(code: ErrorCode, field?: string, parcelId?: string): never {
  throw new RuleError({ code, ...(field && { field }), ...(parcelId && { parcelId }) });
}

export function required(value: string | undefined, field: string) {
  return value?.trim() || fail("missing_field", field);
}

export function status(p: Parcel, ...allowed: ParcelStatus[]) {
  if (!allowed.includes(p.status)) fail("wrong_status", undefined, p.id);
}

export function movable(p: Parcel) {
  if (p.hold) fail("on_hold", undefined, p.id);
}

export function uniqueIds(ids: string[]) {
  if (!ids.length || new Set(ids).size !== ids.length) fail("missing_field", "parcelIds");
  return ids;
}

export function checkWindow(state: AppState, p: Parcel, w: DeliveryWindow, areaId = p.buyer.areaId) {
  if (!w || !isDay(w.day) || !isTime(w.from) || !isTime(w.to) || w.from >= w.to) fail("missing_field", "window");
  const area = state.areas.find(a => a.id === areaId);
  if (!area?.active || area.paused) fail("area_unavailable", "areaId");
  const created = new Date(p.createdAt);
  const day = dayOf(created);
  if (w.day < day || (w.day === day && timeOf(created) > area.cutoff)) fail("wrong_status", "window");
  const booked = state.parcels.filter(other => other.id !== p.id && other.buyer.areaId === areaId &&
    other.status !== "cancelled" && other.window?.day === w.day);
  if (booked.length >= area.dailyCapacity) fail("area_full", "window");
}

export function windowText(w: DeliveryWindow | null) {
  return w ? `${w.day} ${w.from}-${w.to}` : "";
}

// All writers share a private draft, a single timestamp and one audit subject.
export class Context {
  readonly at: string;
  readonly changed = new Set<Parcel>();
  subject?: AuditEntry["subject"];
  before?: string;
  after?: string;
  ignored = false;

  constructor(
    readonly state: AppState,
    readonly actor: User | Parcel,
    readonly action: Command["type"],
    readonly env: Env,
  ) {
    this.at = env.now().toISOString();
  }

  get by() { return "roles" in this.actor ? this.actor.id : "buyer"; }
  get user() { return "roles" in this.actor ? this.actor : fail("not_allowed"); }
  get buyerParcel() { return "buyerToken" in this.actor ? this.actor : fail("not_allowed"); }

  audit(kind: AuditEntry["subject"]["kind"], id: string, before?: string, after?: string) {
    this.subject = { kind, id };
    this.before = before;
    this.after = after;
  }

  parcel(id: string) {
    const p = this.state.parcels.find(p => p.id === id);
    if (!p || !mayActOn(this.state, this.user, this.action, p)) fail("not_found");
    return p;
  }

  parcels(ids: string[]) { return uniqueIds(ids).map(id => this.parcel(id)); }

  area(id: string) {
    if (!dispatchScope(this.user, id)) fail("not_found");
    return this.state.areas.find(a => a.id === id) ?? fail("not_found");
  }

  event(p: Parcel, type: ParcelEventType, details: Partial<ParcelEvent> = {}) {
    this.changed.add(p);
    this.subject ??= { kind: "parcel", id: p.id };
    p.history.push({ id: this.env.newId(), type, at: this.at, by: this.by, track: "parcel", ...details });
  }

  money(p: Parcel, type: ParcelEventType, amountAgorot?: number, note?: string) {
    this.event(p, type, { track: "money", amountAgorot, note });
  }

  send(template: Message["template"], to: Message["to"], values: Message["values"],
       details: Partial<Message> = {}) {
    this.state.messages.push({ id: this.env.newId(), template, at: this.at, to,
      channel: to.kind === "buyer" ? "whatsapp" : "app", values, ...details });
  }

  notify(p: Parcel, template: Message["template"], kind: "buyer" | "shop" | "dispatch",
         values: Message["values"] = {}) {
    const shop = this.state.shops.find(s => s.id === p.shopId)!;
    const to = kind === "buyer" ? { kind, name: p.buyer.name, address: p.buyer.phone }
      : kind === "shop" ? { kind, name: shop.name.en, address: shop.phone }
      : { kind, name: "dispatch", address: "dispatch" };
    this.send(template, to, { parcelId: p.id, shop: shop.name.en, shopAr: shop.name.ar,
      window: windowText(p.window), amount: String(p.amountDueAgorot),
      support: this.state.settings.supportPhone, ...values },
    { parcelId: p.id, ...(kind === "buyer" && { link: "/b/" + p.buyerToken }) });
  }

  delay(p: Parcel, reason: string, next: string) {
    this.notify(p, "delay_dispatch", "dispatch", { reason, next });
    this.notify(p, "delay_shop", "shop", { reason, next });
    this.notify(p, "delay_buyer", "buyer", { reason: reason === "no_money" ? "other" : reason, next });
  }

  localTime(iso = this.at) {
    const d = new Date(iso);
    return { day: dayOf(d), time: timeOf(d) };
  }
}
