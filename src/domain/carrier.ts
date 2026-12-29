import { active, can, dispatchScope } from "./access";
import type { CarrierPreviewRow } from "./api";
import { fail, type Handlers } from "./context";
import { deliver, depart, failure, pickedUp, returned } from "./driver";
import { usedNumber } from "./entries";
import { isAmount, isDay, normalized, parseShekels } from "./rules";
import type { Actor, AppState, CarrierRow, FailureReason } from "./types";

const reasons: FailureReason[] = ["no_answer", "wrong_address", "buyer_not_home", "buyer_refused",
  "no_money", "damaged", "road_closed", "other"];

export function csvRecords(text: string) {
  const result: { raw: string; line: number; fields: string[]; bad: boolean }[] = [];
  let start = 0, line = 1, first = 1, quoted = false, closed = false, bad = false;
  let fields: string[] = [], value = "";
  // Quoted fields may span physical lines. Report the first line of the record.
  for (let i = 0; i <= text.length; i++) {
    const ch = text[i];
    if (quoted && ch !== undefined) {
      if (ch === '"') {
        if (text[i + 1] === '"') { value += '"'; i++; }
        else { quoted = false; closed = true; }
      } else {
        if (ch === "\n") line++;
        value += ch;
      }
    } else if (ch === "," || ch === "\n" || ch === "\r" || ch === undefined) {
      fields.push(value.trim());
      value = "";
      closed = false;
      if (ch === ",") continue;
      const raw = text.slice(start, i);
      if (raw.trim()) result.push({ line: first, fields, raw, bad: bad || quoted });
      if (ch === "\r" && text[i + 1] === "\n") i++;
      first = ++line;
      start = i + 1;
      fields = [];
      bad = false;
    } else if (ch === '"' && !value.trim() && !closed) {
      quoted = true;
    } else {
      if (ch === '"' || (closed && ch.trim())) bad = true;
      value += ch;
    }
  }
  return result;
}

function wellFormed(row: CarrierRow) {
  return !!row.parcelId && ["delivered", "failed", "returned"].includes(row.outcome) &&
    isAmount(row.amountAgorot) && ["cash", "electronic"].includes(row.method) &&
    isDay(row.at.slice(0, 10)) && /T.*(Z|[+-]\d\d:\d\d)$/i.test(row.at) &&
    Number.isFinite(Date.parse(row.at)) && (row.outcome !== "failed" || !!row.reason && reasons.includes(row.reason));
}

export function parseCarrierCsv(text: string): CarrierPreviewRow[] {
  const rows = csvRecords(text.replace(/^\uFEFF/, ""));
  const header = rows[0]?.fields.map(k => k.toLowerCase().replace(/[\s_-]/g, ""));
  const hasHeader = header?.includes("parcelid");
  const keys = hasHeader ? header : ["parcelid", "outcome", "amount", "receiptnumber", "method", "at", "signedby", "reason"];
  if (hasHeader) rows.shift();
  const seen = new Set<string>();
  return rows.map(({ line, raw, fields, bad }) => {
    const data = Object.fromEntries(keys.map((k, i) => [k, fields[i] ?? ""]));
    const amount = data.amount ?? data.amountils ?? data.amountshekels;
    const agorot = data.amountagorot;
    const amountAgorot = agorot !== undefined ? (/^\d+$/.test(agorot) ? Number(agorot) : null)
      : parseShekels(amount || (data.outcome === "delivered" ? "" : "0"));
    const row = {
      line, parcelId: data.parcelid, outcome: data.outcome?.toLowerCase(), amountAgorot: amountAgorot ?? -1,
      receiptNumber: data.receiptnumber ?? data.receipt ?? "", method: data.method?.toLowerCase() || "cash",
      at: data.at ?? data.timestamp ?? "", signedBy: data.signedby ?? "", reason: data.reason || undefined,
    } as CarrierRow;
    if (bad || fields.length > keys.length || !wellFormed(row)) return { line, raw, row: null, problem: "bad_row" };
    const duplicate = seen.has(normalized(row.parcelId));
    seen.add(normalized(row.parcelId));
    return { line, raw, row, problem: duplicate ? "duplicate_row" : null };
  });
}

export function previewCarrierRows(state: AppState, actor: Actor, rows: CarrierPreviewRow[]): CarrierPreviewRow[] {
  const user = active(state, actor);
  const seen = new Set<string>(), receipts = new Set<string>();
  function problem(row: CarrierRow): CarrierPreviewRow["problem"] {
    if (!user || !can(state, actor, "importCarrierReport")) return "not_allowed";
    if (!wellFormed(row)) return "bad_row";
    const p = state.parcels.find(p => p.id === row.parcelId);
    if (!p || !dispatchScope(user, p.buyer.areaId) || p.assignee?.kind !== "carrier") return "not_found";
    if (seen.has(p.id)) return "duplicate_row";
    seen.add(p.id);
    if (Date.parse(row.at) < Date.parse(p.holderSince)) return "wrong_status";
    if (row.outcome === "returned" ? p.status !== "returning" :
      !["confirmed", "picked_up", "out_for_delivery"].includes(p.status)) return "wrong_status";
    if (p.hold && row.outcome !== "returned") return "on_hold";
    const due = row.outcome === "delivered" ? p.amountDueAgorot : 0;
    if (row.amountAgorot !== due || (!due && row.receiptNumber)) return "amount_mismatch";
    if (row.outcome !== "failed" && !row.signedBy?.trim()) return "signature_required";
    if (due) {
      if (!row.receiptNumber?.trim()) return "receipt_required";
      const number = normalized(row.receiptNumber);
      if (receipts.has(number) || usedNumber(state, number)) return "duplicate_receipt";
      receipts.add(number);
    }
    return null;
  }
  return rows.map(r => ({ ...r, problem: r.row ? problem(r.row) : "bad_row" }));
}

export const carrier = {
  importCarrierReport(ctx, { rows }) {
    if (!rows.length) fail("missing_field", "rows");
    const preview = previewCarrierRows(ctx.state, { kind: "user", userId: ctx.by },
      rows.map(row => ({ row, line: row.line, raw: "", problem: null })));
    const invalid = preview.find(r => r.problem);
    if (invalid?.problem) {
      const code = invalid.problem;
      fail(code === "bad_row" || code === "duplicate_row" ? "missing_field" : code, "rows", invalid.row?.parcelId);
    }
    for (const row of rows) {
      const p = ctx.parcel(row.parcelId);
      const at = new Date(row.at).toISOString();
      // The carrier can report a completed stop without sending the two intermediate scans.
      if (p.status === "confirmed") pickedUp(ctx, p, at);
      if (p.status === "picked_up") depart(ctx, p, at);
      if (row.outcome === "delivered") {
        const receipt = row.amountAgorot ? { number: row.receiptNumber, method: row.method,
          amountAgorot: row.amountAgorot, paper: false } : undefined;
        deliver(ctx, p, row.signedBy, "", receipt, undefined, at);
      } else if (row.outcome === "failed") failure(ctx, p, row.reason!, "dispatch", undefined, at);
      else returned(ctx, p, row.signedBy, at);
    }
  },
} satisfies Partial<Handlers>;
