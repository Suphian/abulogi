import type { CarrierPreviewRow, CarrierRow, Parcel } from "@/domain";
import { csvColumns } from "./strings";

export const header = Object.keys(csvColumns).join(",");

// For re-checking the remaining records, including quoted names with commas or line breaks.
export function carrierText(rows: CarrierRow[]) {
  const record = (r: CarrierRow) => [
    r.parcelId, r.outcome, (r.amountAgorot / 100).toFixed(2), r.receiptNumber, r.method, r.at, r.signedBy, r.reason ?? "",
  ].map(field => /[",\r\n]/.test(field) ? '"' + field.replaceAll('"', '""') + '"' : field).join(",");
  return [header, ...rows.map(record)].join("\r\n");
}

export function validRows(preview: CarrierPreviewRow[]) {
  return preview.flatMap(({ problem, row }) => row && !problem ? [row] : []);
}

export function sampleRows(parcels: Parcel[], now: Date): CarrierRow[] {
  const result: CarrierRow[] = [];
  for (const p of parcels) {
    if (p.assignee?.kind !== "carrier") continue;
    const returning = p.status === "returning";
    if (!returning && (p.hold || !["confirmed", "picked_up", "out_for_delivery"].includes(p.status))) continue;
    const amountAgorot = returning ? 0 : p.amountDueAgorot;
    result.push({
      parcelId: p.id, outcome: returning ? "returned" : "delivered", amountAgorot,
      receiptNumber: amountAgorot ? ["CSV", p.id, now.getTime()].join("-") : "",
      method: "cash", at: new Date(Math.max(now.getTime(), Date.parse(p.holderSince))).toISOString(),
      signedBy: p.buyer.name, line: result.length + 2,
    });
  }
  return result;
}
