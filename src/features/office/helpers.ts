import { balanceOf, type Parcel, type PayoutLine, type User } from "@/domain";

export function value(data: FormData, key: string) {
  return String(data.get(key) ?? "").trim();
}

export function names(data: FormData, field = "name") {
  return { en: value(data, field + "En"), ar: value(data, field + "Ar") };
}

export function westernDigits(input: string) {
  return input.replace(/[٠-٩۰-۹]/g, d => String(d.charCodeAt(0) % 16)).replace(/[٫,]/g, ".");
}

export function amountInput(agorot: number) {
  return (agorot / 100).toFixed(2).replace(/\.00$/, "");
}

export function expiring(user: User, now: Date) {
  const left = Date.parse(user.inviteExpiresAt ?? "") - now.getTime();
  return user.status === "invited" && left > 0 && left <= 48 * 3600000;
}

export function startDay(to: string, days: number) {
  return new Date(Date.parse(to) - (days - 1) * 86400000).toISOString().slice(0, 10);
}

export function matches(search: string, ...parts: (string | undefined)[]) {
  const haystack = parts.join(" ").toLowerCase();
  return search.toLowerCase().trim().split(/\s+/).every(word => haystack.includes(word));
}

export function csv(rows: (string | number | undefined)[][]) {
  return "\uFEFF" + rows.map(row => row.map(cell => {
    if (typeof cell === "number") return String(cell);
    const text = cell ?? "";
    const safe = /^[\t\r\n]|^\s*[=+@-]/.test(text) ? "'" + text : text;
    return '"' + safe.replaceAll('"', '""') + '"';
  }).join(",")).join("\r\n");
}

// Only include entries in this batch. A later refund belongs to a different statement.
export function lineAmounts(parcel: Parcel, line: PayoutLine) {
  const entries = parcel.entries.filter(e => line.entryIds.includes(e.id));
  const { paidAgorot, refundedAgorot } = balanceOf({ ...parcel, entries });
  return { collected: paidAgorot, refunds: refundedAgorot, fee: line.feeAgorot, net: line.netAgorot };
}

export function totals(lines: ReturnType<typeof lineAmounts>[]) {
  return lines.reduce((sum, row) => ({
    collected: sum.collected + row.collected, refunds: sum.refunds + row.refunds,
    fee: sum.fee + row.fee, net: sum.net + row.net,
  }), { collected: 0, refunds: 0, fee: 0, net: 0 });
}
