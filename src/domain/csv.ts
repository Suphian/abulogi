import { active, assigned, dispatchScope, has, seesShopMoney } from "./access";
import type { DomainApi } from "./api";
import { windowText } from "./context";
import { manifestRow } from "./contacts";
import { balanceOf, sharesFor, stopCollection } from "./money";
import { parcelsFor } from "./reads";
import { moneyLedger } from "./reports";
import { isOpen, coordinates } from "./rules";

function cell(value: string | number | undefined) {
  if (typeof value === "number") return String(value);
  const text = value ?? "";
  // Quoting alone does not prevent a spreadsheet from executing a formula.
  const safe = /^[\t\r\n]|^\s*[=+@-]/.test(text) ? "'" + text : text;
  return '"' + safe.replaceAll('"', '""') + '"';
}

export function csv(rows: (string | number | undefined)[][]) {
  return "\uFEFF" + rows.map(row => row.map(cell).join(",")).join("\r\n");
}

// Keep deductions numeric. A minus sign in a text cell is escaped as a possible formula.
export function shekels(amount: number) {
  return amount < 0 ? amount / 100 : (amount / 100).toFixed(2);
}

export const statementCsv: DomainApi["statementCsv"] = (s, a, shopId) => {
  if (!seesShopMoney(s, active(s, a), shopId)) return null;
  const parcels = parcelsFor(s, a).filter(p => p.shopId === shopId);
  return csv([["Parcel", "Invoice", "Status", "Money", "Paid ILS", "Refund ILS", "Driver ILS", "AbuLogi ILS", "Net ILS", "References"],
    ...parcels.map(p => {
      const b = balanceOf(p);
      const shares = sharesFor(p);
      const refs = s.payouts.filter(batch => batch.status === "paid" && batch.lines.some(l => l.parcelId === p.id));
      return [p.id, p.invoiceNumber, p.status, p.money, shekels(b.paidAgorot), shekels(b.refundedAgorot),
        shekels(shares.feeAgorot), shekels(shares.serviceFeeAgorot), shekels(shares.netAgorot), refs.map(b => b.reference).join(", ")];
    })]);
};

export const ledgerCsv: DomainApi["ledgerCsv"] = (s, a, filter) => {
  if (!has(active(s, a), "owner", "admin", "finance")) return null;
  return csv([["Time", "Kind", "Shop", "Parcel", "Amount ILS", "Stage", "Method", "Number", "By", "Note"],
    ...moneyLedger(s, a, filter).map(r => [r.at, r.kind, r.shopId, r.parcelId, shekels(r.amountAgorot),
      r.stage, r.method, r.number, r.by, r.note])]);
};

export const manifestCsv: DomainApi["manifestCsv"] = (s, a, driverId, day) => {
  const u = active(s, a);
  if (!u || !has(u, "owner", "dispatcher") ||
    !s.users.some(d => d.id === driverId && has(d, "driver"))) return null;
  const stops = parcelsFor(s, a).filter(p => dispatchScope(u, p.buyer.areaId) && isOpen(p) &&
    assigned(p, driverId) && p.window?.day === day).sort((x, y) => (x.stopOrder ?? 0) - (y.stopOrder ?? 0));
  return csv([["Stop", "Parcel", "Window", "Buyer", "Locality", "Landmark", "Due ILS"],
    ...stops.map(p => ({ ...manifestRow(p), amountDueAgorot: stopCollection(p), pin: p.buyer.mapPin })).map(p => [p.stopOrder ?? "", p.id, windowText(p.window), p.buyer.name,
      p.buyer.locality.ar, p.buyer.landmark || (p.pin && coordinates(p.pin)), shekels(p.amountDueAgorot)])]);
};
