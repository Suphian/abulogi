import { fail, required, type Context } from "./context";
import { balanceOf, sharesFor, type shiftAmounts } from "./money";
import { dayOf, isAmount, normalized } from "./rules";
import type { AppState, Assignee, MoneyEntry, Parcel, ReceiptInput } from "./types";

export function usedNumber(state: AppState, number: string) {
  return state.parcels.some(p => p.entries.some(e => normalized(e.number) === normalized(number)));
}

export function bankReference(state: AppState, reference: string) {
  const value = required(reference, "reference");
  if ([...state.remittances, ...state.payouts].some(x => x.reference &&
    normalized(x.reference) === normalized(value))) fail("duplicate_reference", "reference");
  return value;
}

export function addEntry(ctx: Context, p: Parcel, receipt: ReceiptInput, kind: MoneyEntry["kind"],
                         office: boolean, note?: string, at = ctx.at) {
  const number = required(receipt.number, "number");
  if (usedNumber(ctx.state, number)) fail("duplicate_receipt", "number");
  if (!isAmount(receipt.amountAgorot) || !receipt.amountAgorot) fail("bad_amount", "amountAgorot");
  if (!["cash", "electronic"].includes(receipt.method)) fail("missing_field", "method");
  const by = !office && p.assignee?.kind === "carrier" ? "carrier" : ctx.by;
  const entry: MoneyEntry = { id: ctx.env.newId(), number, kind, method: receipt.method,
    amountAgorot: receipt.amountAgorot, paper: receipt.paper, by, note, at,
    stage: office ? "reconciled" : "held" };
  p.entries.push(entry);
  return entry;
}

export function collect(ctx: Context, p: Parcel, receipt: ReceiptInput, later: boolean,
                        office: boolean, reason?: string, at = ctx.at) {
  const balance = balanceOf(p).balanceAgorot;
  if (!balance) fail("nothing_owed");
  if (!receipt?.number?.trim()) fail("receipt_required", "number");
  const amount = receipt.amountAgorot;
  if (!amount || !isAmount(amount)) fail("bad_amount", "amountAgorot");
  if (amount > balance) fail("amount_mismatch", "amountAgorot");
  const partial = amount < balance;
  if (partial && !office) {
    if (!ctx.state.settings.allowPartPayment) fail("part_payment_off");
    if (!reason?.trim()) fail("part_reason_required", "partReason");
  }
  const entry = addEntry(ctx, p, receipt, "payment", office, reason, at);
  ctx.event(p, later ? "balance_paid" : partial ? "part_payment" : "payment_collected",
    { at, by: entry.by, track: "money", amountAgorot: amount, note: reason });
  if (later || partial) ctx.notify(p, later ? "balance_paid_shop" : "part_paid_shop", "shop",
    { amount: String(amount), balance: String(balance - amount) });
}

export function handOver(ctx: Context, source: Assignee, parcels: Parcel[], receivedAgorot: number,
                         note?: string, reference?: string, method?: MoneyEntry["method"],
                         shift?: ReturnType<typeof shiftAmounts>, feeBankId?: string) {
  if (!isAmount(receivedAgorot)) fail("bad_amount", "receivedAgorot");
  const id = ctx.env.newId();
  const parcelIds: string[] = [], entryIds: string[] = [];
  let expectedAgorot = 0;
  for (const p of parcels) {
    const entries = p.entries.filter(e => e.stage === "held" && (!method || e.method === method) &&
      e.by === (source.kind === "carrier" ? "carrier" : source.userId));
    if (!entries.length) {
      if (source.kind === "carrier") fail("nothing_to_hand_over", undefined, p.id);
      continue;
    }
    parcelIds.push(p.id);
    for (const e of entries) {
      e.stage = "handed_over";
      e.remittanceId = id;
      entryIds.push(e.id);
      expectedAgorot += e.amountAgorot;
      ctx.money(p, "handed_over", e.amountAgorot);
    }
  }
  const keptAgorot = shift?.keepAgorot ?? 0;
  if (shift && method === "cash") expectedAgorot = shift.handOverAgorot;
  if (!entryIds.length && shift?.driverFees.length) {
    // No driver receipts this shift, only returns or later payments taken at the office.
    parcelIds.push(...shift.driverFees.map(f => f.parcelId));
  } else if (!entryIds.length) {
    if (source.kind !== "driver" || receivedAgorot !== 0) fail("nothing_to_hand_over");
    ctx.audit("user", source.userId);
    return;
  }
  if (source.kind === "driver" && method === "cash" && receivedAgorot !== expectedAgorot) {
    note = required(note, "note");
  }
  ctx.state.remittances.push({ id, source, parcelIds, entryIds, expectedAgorot, receivedAgorot,
    ...(shift && { keptAgorot, feeBankId, driverFees: shift.driverFees, driverOwedAgorot: shift.driverOwedAgorot }),
    status: entryIds.length || receivedAgorot ? "submitted" : "matched", createdAt: ctx.at, day: dayOf(new Date(ctx.at)), createdBy: ctx.by, note, reference, method });
  ctx.audit("remittance", id);
  // A mixed shift records the fees on its cash handover. Only link the bank
  // transfer if one of its receipts actually earned part of those fees.
  if (method === "electronic" && !shift &&
    parcels.some(p => sharesFor(p, e => e.remittanceId === id, false).feeAgorot > 0)) return id;
}
