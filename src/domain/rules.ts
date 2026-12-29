import type { NextStep, ShopLabel } from "./api";
import type { Day, DeliveryWindow, LatLng, Parcel, Role } from "./types";

const clock = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Hebron", hourCycle: "h23", year: "numeric", month: "2-digit",
  day: "2-digit", hour: "2-digit", minute: "2-digit",
});

function localParts(date: Date) {
  return Object.fromEntries(clock.formatToParts(date).map(({ type, value }) => [type, value]));
}

export function dayOf(date: Date): Day {
  const { year, month, day } = localParts(date);
  return `${year}-${month}-${day}`;
}

export function timeOf(date: Date) {
  const { hour, minute } = localParts(date);
  return `${hour}:${minute}`;
}

// Resolve a Hebron wall time without relying on the computer's time zone.
export function windowEnd(w: DeliveryWindow) {
  const target = Date.parse(w.day + "T" + w.to + ":00Z");
  let instant = target;
  // Recheck the offset if the first adjustment crosses a daylight-saving boundary.
  for (let i = 0; i < 2; i++) {
    const { year, month, day, hour, minute } = localParts(new Date(instant));
    const local = Date.parse(`${year}-${month}-${day}T${hour}:${minute}:00Z`);
    if (local === target) break;
    instant += target - local;
  }
  return instant;
}

export function isDay(day: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  const date = new Date(day + "T00:00:00Z");
  return Number.isFinite(date.getTime()) && date.toISOString().startsWith(day);
}

export function isTime(value: string) {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

export function normalized(value: string) {
  return value.replace(/\s/g, "").toLowerCase();
}

/** INV-1, INV-2 and so on: one above the highest INV number the shop has used. */
export function nextInvoiceNumber(parcels: Parcel[], shopId: string) {
  const used = parcels.filter(p => p.shopId === shopId).map(p => normalized(p.invoiceNumber));
  // Up to 15 digits stay exact. Step past any longer number that is already taken.
  let next = 1 + Math.max(0, ...used.map(number => Number(/^inv-(\d{1,15})$/.exec(number)?.[1] ?? 0)));
  while (used.includes("inv-" + next)) next++;
  return "INV-" + next;
}

export { mobile } from "./phone";

export function parseShekels(input: string): number | null {
  const text = input.trim()
    .replace(/[٠-٩]/g, digit => String(digit.charCodeAt(0) - 0x660))
    .replace("٫", ".");
  if (!/^\d+(?:\.\d{1,2})?$/.test(text)) return null;
  const [whole, fraction = ""] = text.split(".");
  const amount = Number(whole + fraction.padEnd(2, "0"));
  return Number.isSafeInteger(amount) ? amount : null;
}

export function isOpen(p: Parcel) {
  return !["delivered", "returned", "cancelled"].includes(p.status);
}

// The courier cannot change once the parcel leaves the shop.
export function assignmentAllowed(p: Parcel) {
  return p.holder.kind === "shop" && isEditable(p);
}

export function nextStep(p: Parcel): NextStep {
  if (!isOpen(p)) return "none";
  if (p.hold || p.status === "attempt_failed" ||
    (p.status !== "returning" && (p.returnRequest || p.buyerReply.state === "reschedule_requested"))) return "decide";
  if (p.status === "submitted") return "assign_pickup";
  if (p.status === "confirmed") return "pick_up";
  if (p.status === "out_for_delivery") return "deliver";
  if (p.status === "returning") return "hand_back";
  return "start_delivery";
}

// The timeline retains every report. Only the current leg can still be blocked.
export function activeDriverUpdate(p: Parcel) {
  if (!isOpen(p)) return;
  const latest = p.history.findLast(e => e.update || e.type === "hold_lifted" ||
    e.type === "window_changed" || e.type === "retry_scheduled" ||
    e.type === "attempt_failed" || e.type === "return_started");
  if (latest?.update && p.assignee?.kind === "driver" && latest.by === p.assignee.userId) return latest;
}

export function lateSince(p: Parcel, now: Date) {
  if (!isOpen(p)) return null;
  const end = p.window && windowEnd(p.window);
  const report = activeDriverUpdate(p);
  const attempt = p.status === "attempt_failed" && p.attempts.at(-1);
  const incident = p.hold?.reason === "road_closed" ? p.hold.at
    : report?.update?.kind === "checkpoint" || report?.update?.kind === "road_closed" ? report.at
    : attempt && attempt.reason === "road_closed" ? attempt.at : null;
  if (end !== null && end < now.getTime() && (!incident || end < Date.parse(incident))) {
    return new Date(end).toISOString();
  }
  return incident;
}

// Include completed bookings in the day's total.
export function areaLoad(parcels: Parcel[], areaId: string, from: Day, to = from) {
  return parcels.filter(p => p.buyer.areaId === areaId && p.status !== "cancelled" &&
    p.window && p.window.day >= from && p.window.day <= to).length;
}

export function isEditable(p: Parcel) {
  return p.status === "submitted" || p.status === "confirmed";
}

export function validWeight(grams?: number) {
  return grams === undefined || (Number.isSafeInteger(grams) && grams > 0);
}

/** A pin on paper, where nobody can tap it. Five decimals is about a metre. */
export function coordinates({ lat, lng }: LatLng) {
  return lat.toFixed(5) + ", " + lng.toFixed(5);
}

export function isAmount(value: number) {
  return Number.isSafeInteger(value) && value >= 0;
}

export function validPoint(point: LatLng) {
  return Number.isFinite(point.lat) && Math.abs(point.lat) <= 90 &&
    Number.isFinite(point.lng) && Math.abs(point.lng) <= 180;
}

export function shopLabel(p: Parcel): ShopLabel {
  if (p.hold) return "on_hold";
  if (p.status === "attempt_failed") return "problem";
  if (p.status === "delivered") {
    if (p.money === "part_paid") return "delivered_part_paid";
    if (p.money === "refunded" || p.money === "paid") return p.money;
    return "delivered_payout_pending";
  }
  return p.status;
}

export function homePathFor(roles: Role[]) {
  if (roles.some(role => ["owner", "admin", "finance", "payout_approver"].includes(role))) {
    return "/office";
  }
  if (roles.includes("dispatcher")) return "/dispatch";
  if (roles.includes("driver")) return "/driver";
  if (roles.includes("merchant")) return "/shop";
  return "/";
}
