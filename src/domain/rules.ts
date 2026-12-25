import type { ShopLabel } from "./api";
import type { Area, Day, LatLng, Parcel, ParcelSize, Role, Settings } from "./types";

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

export function mobile(value: string) {
  const local = value.replace(/[٠-٩۰-۹]/g, digit => String(digit.charCodeAt(0) % 16))
    .replace(/[\s()-]/g, "").replace(/^(\+|00)97[02]0?/, "0");
  return /^05[69]\d{7}$/.test(local) ? local : null;
}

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

export function isEditable(p: Parcel) {
  return p.status === "submitted" || p.status === "confirmed";
}

export function feeFor(area: Area, size: ParcelSize, settings: Settings) {
  return area.feeAgorot + settings.sizeSurchargeAgorot[size];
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
