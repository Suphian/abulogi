import type { AuditEntry, Lang, Role, Settings, VehicleKind } from "@/domain";
import { sayText } from "@/domain/demoText";
import { w, week } from "@/features/office/strings";
import { formatMoney, parcelSize, role, vehicleKind } from "@/i18n";
import { settings, words } from "./strings";

export const isolate = (value: string) => "\u2066" + value + "\u2069";
const separator = " · ";

function setting(key: keyof Settings, value: string, lang: Lang) {
  const raw = JSON.parse(value);
  switch (key) {
    case "workDays": return (raw as number[]).map(day => week[day][lang]).join(separator);
    case "allowPartPayment": return (raw ? words.yes : words.no)[lang];
    case "returnFeeAgorot": case "maxAmountDueAgorot": return isolate(formatMoney(raw, lang));
    case "companyName": case "carrierName": return raw[lang];
    case "hub": return raw.name[lang];
    case "sizeSurchargeAgorot":
      return (["small", "medium", "large"] as const)
        .map(size => parcelSize[size][lang] + " " + isolate(formatMoney(raw[size], lang))).join(separator);
    default: return isolate(String(raw));
  }
}

// The log stores short snapshots, not the live record. Never fill in a
// truncated snapshot with today's values or expose internal field names.
export function describeChange(action: AuditEntry["action"], value: string | undefined, lang: Lang,
  scopeNames: Map<string, string>) {
  if (value === undefined) return "";
  if (!value) return words.unset[lang];
  if (action === "changeRoles") {
    return value.split(", ").map(key => Object.hasOwn(role, key) ? role[key as Role][lang]
      : scopeNames.get(key) ?? words.unknown[lang]).join(separator);
  }
  if (action === "saveShop") {
    const match = value.match(/^(\S+) (.+) (\d{4})$/);
    return match ? [isolate(match[1]), sayText(match[2], lang), isolate(match[3])].join(separator) : words.partial[lang];
  }
  if (action === "saveArea") {
    const [fee, cost, limit, cutoff, active] = value.split(" ");
    if (!active) return words.partial[lang];
    return [w.fee[lang] + " " + isolate(formatMoney(Number(fee), lang)),
      w.cost[lang] + " " + isolate(formatMoney(Number(cost), lang)),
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
  return action === "changePhone" ? isolate(value) : sayText(value, lang);
}
