import { dispatchScope, mayActOn } from "./access";
import { dayOf, isDay, isTime, timeOf, windowEnd } from "./rules";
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

export function checkWindow(ctx: Context, p: Parcel, w: DeliveryWindow) {
  const { state } = ctx;
  if (!w || !isDay(w.day) || !isTime(w.from) || !isTime(w.to) || w.from >= w.to) fail("missing_field", "window");
  const pickup = ctx.localTime(p.pickupAt ?? p.createdAt);
  if (w.day < pickup.day || (w.day === pickup.day && w.from < pickup.time)) fail("wrong_status", "window");
  if (windowEnd(w) < Date.parse(ctx.at)) fail("wrong_status", "window");
  const area = state.areas.find(a => a.id === p.buyer.areaId);
  if (!area?.active || area.paused) fail("area_unavailable", "areaId");
}

export function windowText(w: DeliveryWindow | null) {
  return w ? `${w.day} ${w.from}-${w.to}` : "";
}

export function driverRecipient(driver: User): Message["to"] {
  return { kind: "driver", userId: driver.id, name: driver.name.en, address: driver.phone ?? driver.id };
}

// All writers share a private draft and a single timestamp.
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

  writeAudit(action = this.action, subject = this.subject) {
    if (action === "passOffer") return;
    if (action === "acceptOffer") action = "assignParcels";
    if (action === "confirmPayoutSent" && this.state.payouts.some(b => b.id === subject?.id && b.status === "rejected")) {
      action = "rejectPayout";
    }
    if (!subject) throw new Error("Missing audit subject for " + action);
    this.state.audit.push({ id: this.env.newId(), at: this.at, by: this.by, action,
      subject, before: this.before, after: this.after });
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
    const event: ParcelEvent = { id: this.env.newId(), type, at: this.at, by: this.by, track: "parcel", ...details };
    p.history.push(event);
    if (event.holder) {
      p.holder = event.holder;
      p.holderSince = event.at;
    }
  }

  money(p: Parcel, type: ParcelEventType, amountAgorot?: number, note?: string) {
    this.event(p, type, { track: "money", amountAgorot, note });
  }

  send(template: Message["template"], to: Message["to"], values: Message["values"],
       details: Partial<Message> = {}) {
    this.state.messages.push({ id: this.env.newId(), template, at: this.at, to,
      channel: to.kind !== "buyer" ? "app" : to.address.includes("@") ? "email" : "whatsapp", values, ...details });
  }

  notify(p: Parcel, template: Message["template"], kind: "buyer" | "shop" | "dispatch",
         values: Message["values"] = {}) {
    const shop = this.state.shops.find(s => s.id === p.shopId)!;
    const { name, phone, whatsapp, email } = p.buyer;
    const to = kind === "buyer" ? { kind, name, address: whatsapp || phone || email || "" }
      : kind === "shop" ? { kind, name: shop.name.en, address: shop.phone }
      : { kind, name: "dispatch", address: "dispatch" };
    this.send(template, to, { parcelId: p.id, shop: shop.name.en, shopAr: shop.name.ar,
      window: windowText(p.window), amount: String(p.amountDueAgorot),
      support: this.state.settings.supportPhone, ...values },
    { parcelId: p.id, ...(kind === "buyer" && { link: "/b/" + p.buyerToken }) });
  }

  feeRaised(p: Parcel) {
    p.boardSince = p.raisedAt = this.at;
    for (const answer of this.state.offerAnswers ?? []) {
      if (!answer.accepted && answer.parcelIds.includes(p.id)) answer.superseded = true;
    }
  }

  returnToBoard(p: Parcel, event: "pickup_cancelled" | "unassigned", note?: string) {
    status(p, "confirmed");
    if (p.assignee?.kind === "driver" && p.assignee.userId !== this.by) this.notifyCancellation(p);
    p.assignee = null;
    delete p.deliveryPinId;
    p.stopOrder = null;
    p.status = "submitted";
    p.boardSince = this.at;
    delete p.raisedAt;
    this.event(p, event, { note });
    this.notify(p, "pickup_cancelled_shop", "shop");
  }

  notifyCancellation(p: Parcel) {
    const a = p.assignee;
    if (a?.kind !== "driver") return;
    const driver = this.state.users.find(u => u.id === a.userId)!;
    this.send("pickup_cancelled_driver", driverRecipient(driver),
      { parcelId: p.id, shop: this.state.shops.find(s => s.id === p.shopId)!.name.en }, { parcelId: p.id });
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
