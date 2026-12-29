import { itemDue, parseShekels, type Area, type LatLng, type Parcel, type ParcelDraft, type ParcelSize, type PaymentType } from "@/domain";
import { importedPickup } from "@/domain/orders";
import { contactFields } from "@/domain/phone";
import { dayOf, timeOf } from "@/domain/rules";
import { carryDraft, carryFields, type CarryFields } from "./carry/fields";

const number = "([+-]?\\d{1,3}(?:\\.\\d+)?)";
const pair = new RegExp("^" + number + "\\s*,\\s*" + number + "$");

export function westernDigits(text: string) {
  return text.replace(/[٠-٩۰-۹]/g, digit => String(digit.charCodeAt(0) % 16)).replaceAll("٫", ".");
}

function coordinates(match: RegExpMatchArray | null): LatLng | null {
  if (!match) return null;
  const lat = Number(match[1]);
  const lng = Number(match[2]);
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;
}

export function parseMapPin(input: string): LatLng | null {
  const text = westernDigits(input.trim()).replace("،", ",");
  const direct = text.match(pair);
  if (direct) return coordinates(direct);
  try {
    const url = new URL(text);
    if (!/^https?:$/.test(url.protocol) ||
        !/^(?:www\.|maps\.)?google\.(?:com|ps|co\.il|[a-z]{2}|com\.[a-z]{2}|co\.[a-z]{2})$/i.test(url.hostname) ||
        !(url.hostname.startsWith("maps.") || /^\/maps(?:\/|$)/.test(url.pathname))) return null;
    const path = decodeURIComponent(url.pathname);
    // The marker in a place link is more precise than the viewport after @.
    const marker = path.match(new RegExp("!3d" + number + "!4d" + number + "(?=!|/|$)"));
    if (marker) return coordinates(marker);
    for (const key of ["destination", "query", "q", "ll", "center"]) {
      const value = url.searchParams.get(key);
      if (value) return coordinates(value.replace(/^loc:/, "").trim().match(pair));
    }
    const pin = path.match(new RegExp("/(?:place/|search/|@)" + number + ",\\s*" + number + "(?=[,/]|$)"));
    return coordinates(pin);
  } catch {
    return null;
  }
}

export interface DraftFields extends CarryFields {
  name: string;
  phone: string;
  whatsapp: string;
  email: string;
  areaId: string;
  locality: string;
  landmark: string;
  mapPin: string;
  pickupName: string;
  pickupPin: string;
  pickupAt: string;
  weightGrams: string;
  contents: string;
  size: ParcelSize;
  invoiceNumber: string;
  payment: PaymentType;
  itemAgorot: string;
  feeAgorot: string;
  prepaidAgorot: string;
}

function pickupTime(at?: string) {
  if (!at) return "";
  const date = new Date(at);
  return dayOf(date) + "T" + timeOf(date);
}

export function fieldsFor(parcel?: Parcel): DraftFields {
  const buyer = parcel?.buyer;
  const pin = buyer?.mapPin;
  const pickup = parcel?.pickup;
  return {
    name: buyer?.name ?? "", ...contactFields(buyer ?? {}), email: buyer?.email ?? "", areaId: buyer?.areaId ?? "",
    locality: buyer?.locality.en ?? "", landmark: buyer?.landmark ?? "",
    mapPin: pin ? `${pin.lat}, ${pin.lng}` : "",
    pickupName: pickup?.name.en ?? "",
    pickupPin: pickup?.at ? [pickup.at.lat, pickup.at.lng].join(", ") : "",
    pickupAt: pickupTime(parcel?.pickupAt), weightGrams: String(parcel?.weightGrams ?? ""),
    contents: parcel?.contents ?? "", size: parcel?.size ?? "small", invoiceNumber: parcel?.invoiceNumber ?? "",
    payment: parcel?.payment ?? "on_delivery",
    itemAgorot: parcel && itemDue(parcel) ? String(itemDue(parcel) / 100) : "",
    feeAgorot: parcel ? String(parcel.feeAgorot / 100) : "",
    prepaidAgorot: parcel?.prepaidAgorot === undefined ? "" : String(parcel.prepaidAgorot / 100),
    ...carryFields(parcel),
  };
}

export function amountFor(fields: DraftFields) {
  return fields.payment === "prepaid" ? 0 : parseShekels(fields.itemAgorot);
}

export function toDraft(fields: DraftFields, area?: Area, original?: Parcel): ParcelDraft {
  const { name, phone, whatsapp, email, areaId, landmark, contents, size, invoiceNumber, payment } = fields;
  const locality = area?.localities.find(item => item.en === fields.locality);
  const grams = westernDigits(fields.weightGrams.trim());
  const place = fields.pickupName.trim();
  const at = parseMapPin(fields.pickupPin);
  const saved = original?.pickup;
  const samePlace = saved && place === saved.name.en && at?.lat === saved.at?.lat && at?.lng === saved.at?.lng;
  const pickup = samePlace ? saved : place ? { name: { en: place, ar: place }, at } : undefined;
  // Preserve the exact instant (including seconds) when editing another field.
  const pickupAt = fields.pickupAt === pickupTime(original?.pickupAt) ? original?.pickupAt
    : importedPickup(fields.pickupAt) ?? (fields.pickupAt ? "" : undefined);
  return {
    pickup, pickupAt, weightGrams: !grams ? undefined : /^\d+$/.test(grams) ? Number(grams) : NaN,
    contents, size, invoiceNumber, payment, itemAgorot: amountFor(fields) ?? 0,
    feeAgorot: parseShekels(fields.feeAgorot) ?? 0,
    prepaidAgorot: payment === "prepaid" && fields.prepaidAgorot.trim()
      ? parseShekels(fields.prepaidAgorot) ?? NaN : undefined,
    ...carryDraft(fields),
    buyer: {
      name, phone: phone || undefined, whatsapp: whatsapp || undefined, email: email || undefined,
      areaId, landmark, locality: locality ?? { en: "", ar: "" },
      mapPin: parseMapPin(fields.mapPin) ?? undefined,
    },
  };
}
