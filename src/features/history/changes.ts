import type { AuditEntry, Lang, Role, Settings, VehicleKind } from "@/domain";
import { sayText } from "@/domain/demoText";
import type { ShopChange } from "@/domain/shopSettings";
import { w, week } from "@/features/office/strings";
import { formatMoney, parcelSize, paymentType, role, vehicleKind, vehicleList } from "@/i18n";
import { settings, shopChoices, words } from "./strings";

export const isolate = (value: string) => "\u2066" + value + "\u2069";
const separator = " · ";
// The log keeps a phone and a different WhatsApp number together.
const numbers = (value: string) => value.split("/").map(isolate).join(separator);

function setting(key: keyof Settings, value: string, lang: Lang) {
  const raw = JSON.parse(value);
  switch (key) {
    case "serviceFeeBps": return isolate(String(raw / 100) + "%");
    case "workDays": return (raw as number[]).map(day => week[day][lang]).join(separator);
    case "allowPartPayment": return (raw ? words.yes : words.no)[lang];
    case "returnFeeAgorot": case "maxAmountDueAgorot": return isolate(formatMoney(raw, lang));
    case "companyName": case "carrierName": return raw[lang];
    case "sizeSurchargeAgorot":
      return (["small", "medium", "large"] as const)
        .map(size => parcelSize[size][lang] + " " + isolate(formatMoney(raw[size], lang))).join(separator);
    default: return isolate(String(raw));
  }
}

function shopChange(change: ShopChange, lang: Lang) {
  const { contactName, phone, whatsapp, size, vehicles, fragile, payment, town } = change;
  const shown = {
    contactName: contactName && sayText(contactName, lang),
    phone: phone && isolate(phone),
    whatsapp: whatsapp && isolate(whatsapp),
    size: size && parcelSize[size][lang],
    vehicles: vehicles && vehicleList(vehicles, lang),
    fragile: (fragile ? words.yes : words.no)[lang],
    payment: payment && paymentType[payment][lang],
    town: town && town.locality[lang],
  };
  return (Object.keys(shopChoices) as (keyof ShopChange)[]).filter(key => key in change)
    .map(key => shopChoices[key][lang] + " " + (shown[key] || words.unset[lang])).join(separator);
}

// The log stores short snapshots, not the live record. Never fill in a
// truncated snapshot with today's values or expose internal field names.
export function describeChange(action: AuditEntry["action"], value: string | undefined, lang: Lang,
  scopeNames: Map<string, string>) {
  if (value === undefined) return "";
  if (!value) return words.unset[lang];
  if (action === "raiseFee") return isolate(formatMoney(Number(value), lang));
  if (action === "changeRoles") {
    return value.split(", ").map(key => Object.hasOwn(role, key) ? role[key as Role][lang]
      : scopeNames.get(key) ?? words.unknown[lang]).join(separator);
  }
  if (action === "addPayoutAccount") return value.replace(/^(.+) (\d{4})$/, (_, bank, last4) =>
    sayText(bank, lang) + separator + isolate(last4));
  if (action === "saveShop") {
    // Only its numbers until the shop has given its bank details.
    if (!value.includes(" ")) return numbers(value);
    const match = value.match(/^(\S+) (.+) (\d{4})$/);
    return match ? [numbers(match[1]), sayText(match[2], lang), isolate(match[3])].join(separator) : words.partial[lang];
  }
  if (action === "saveArea") {
    const [fee, limit, cutoff, active] = value.split(" ");
    if (!active) return words.partial[lang];
    return [w.suggestedFee[lang] + " " + isolate(formatMoney(Number(fee), lang)),
      w.daily[lang] + " " + limit, w.cutoff[lang] + " " + isolate(cutoff),
      (active === "true" ? w.active : w.inactive)[lang]].join(separator);
  }
  if (action === "saveSettings") {
    return value.split(/, (?=\w+=)/).map(part => {
      const split = part.indexOf("=");
      const key = part.slice(0, split) as keyof Settings;
      if (!Object.hasOwn(settings, key)) return words.partial[lang];
      try {
        return settings[key][lang] + " " + setting(key, part.slice(split + 1), lang);
      } catch {
        return words.partial[lang];
      }
    }).join(separator);
  }
  if (action === "setVehicle") return (vehicleKind[value as VehicleKind] ?? words.unknown)[lang];
  if (action === "saveShopSettings") {
    try {
      return shopChange(JSON.parse(value), lang);
    } catch {
      return words.partial[lang];
    }
  }
  return action === "changePhone" ? numbers(value) : sayText(value, lang);
}
