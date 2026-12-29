import { SCHEMA_VERSION, type AppState, type Role, type UserStatus } from "@/domain";
import type { SentCode } from "@/domain/recipientCode";

const roleNames: readonly Role[] = [
  "owner", "admin", "dispatcher", "finance", "payout_approver", "merchant", "driver",
];
const statuses: readonly unknown[] = ["active", "invited", "suspended", "pending", "declined"] satisfies UserStatus[];

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function rows(value: unknown): value is Record<string, unknown>[] {
  return Array.isArray(value) && value.every((row) => record(row) && typeof row.id === "string");
}

function text(value: unknown) {
  return record(value) && typeof value.en === "string" && typeof value.ar === "string";
}

function point(value: unknown) {
  return record(value) && Number.isFinite(value.lat) && Number.isFinite(value.lng);
}

function person(user: Record<string, unknown>) {
  return text(user.name) &&
    Array.isArray(user.roles) && user.roles.every((role) => roleNames.includes(role)) &&
    statuses.includes(user.status) &&
    (user.phone === undefined || typeof user.phone === "string") &&
    (user.email === undefined || typeof user.email === "string") &&
    (user.online === undefined || typeof user.online === "boolean") &&
    rows(user.sessions) && user.sessions.every((device) =>
      typeof device.device === "string" && typeof device.lastSeenAt === "string"
    );
}

// Check the persisted structure here. Permissions and business rules stay in the domain.
export function isAppState(value: unknown): value is AppState & { revision?: number } {
  return record(value) &&
    value.schemaVersion === SCHEMA_VERSION &&
    (value.revision === undefined || Number.isSafeInteger(value.revision)) &&
    Number.isSafeInteger(value.nextParcelNumber) &&
    record(value.settings) && text(value.settings.companyName) &&
    text(value.settings.carrierName) && typeof value.settings.supportPhone === "string" &&
    Array.isArray(value.settings.workDays) && record(value.settings.sizeSurchargeAgorot) &&
    Number.isSafeInteger(value.settings.serviceFeeBps) &&
    typeof value.settings.allowPartPayment === "boolean" &&
    Array.isArray(value.driverLocations) && value.driverLocations.every(location =>
      record(location) && point(location) && typeof location.userId === "string" &&
      typeof location.at === "string" && (location.source === "phone" || location.source === "pretend")
    ) &&
    rows(value.users) && value.users.every(person) &&
    (value.offerAnswers === undefined || (Array.isArray(value.offerAnswers) && value.offerAnswers.every(answer =>
      record(answer) && typeof answer.driverId === "string" && Array.isArray(answer.parcelIds) &&
      answer.parcelIds.every((id: unknown) => typeof id === "string") && typeof answer.at === "string" &&
      typeof answer.accepted === "boolean" && Number.isSafeInteger(answer.feeAgorot) &&
      Number.isFinite(answer.addedKm) && Number.isFinite(answer.tripKm)
    ))) &&
    rows(value.shops) && value.shops.every((shop) => text(shop.name) && record(shop.payoutAccount)) &&
    rows(value.areas) && value.areas.every((area) =>
      text(area.name) && point(area.center) && Array.isArray(area.localities) && area.localities.every(text)
    ) &&
    rows(value.parcels) && value.parcels.every((parcel) =>
      typeof parcel.trackingNumber === "string" && typeof parcel.buyerToken === "string" &&
      Number.isSafeInteger(parcel.serviceFeeBps) && Number.isSafeInteger(parcel.serviceFeeAgorot) &&
      (parcel.cancelledDrivers === undefined || (Array.isArray(parcel.cancelledDrivers) &&
        parcel.cancelledDrivers.every((id: unknown) => typeof id === "string"))) &&
      record(parcel.buyer) && text(parcel.buyer.locality) && record(parcel.buyerReply) &&
      record(parcel.holder) && typeof parcel.holder.kind === "string" && typeof parcel.holderSince === "string" &&
      typeof parcel.status === "string" && typeof parcel.money === "string" &&
      Array.isArray(parcel.attempts) && rows(parcel.entries) && rows(parcel.history)
    ) &&
    rows(value.issues) && rows(value.audit) &&
    rows(value.remittances) && value.remittances.every((item) =>
      Array.isArray(item.parcelIds) && Array.isArray(item.entryIds)
    ) &&
    rows(value.payouts) && value.payouts.every((item) => Array.isArray(item.lines)) &&
    rows(value.messages) && value.messages.every((item) => record(item.to) && record(item.values));
}

export interface TabSession {
  userId: string;
  sessionId: string;
}

export function isTabSession(value: unknown): value is TabSession {
  return record(value) && typeof value.userId === "string" && typeof value.sessionId === "string";
}

export function isSentCode(value: unknown): value is SentCode {
  return record(value) && typeof value.number === "string" && typeof value.key === "string" &&
    typeof value.code === "string" && record(value.to) && typeof value.to.address === "string" &&
    ["whatsapp", "sms", "email"].includes(value.to.channel as string);
}
