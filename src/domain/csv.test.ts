import { expect, it } from "vitest";
import { admin, create, dispatch, draft, driver, finance, fixture, shop, user, window, conserved } from "./fixtures";
import { balanceOf, ledgerCsv, manifestCsv, moneyLedger, overview, runFor, parseCarrierCsv, previewCarrierRows, statementCsv, type CarrierRow } from "./index";

const header = "parcel_id,outcome,amount,receipt_number,method,at,signed_by,reason";
const first = 'ABU-1,delivered,150.00,"رقم, ""واحد""",cash,2026-12-25T12:00:00+02:00,"سمر, الخليل",';
const row: CarrierRow = { line: 2, outcome: "delivered", parcelId: "ABU-1", amountAgorot: 15000,
  method: "cash", receiptNumber: "A-1", at: "2026-12-25T10:00:00Z", signedBy: "سمر" };
const preview = (row: CarrierRow) => ({ row, problem: null, line: row.line, raw: "" });

it("reads BOM, quotes, Arabic, embedded lines, CRLF, duplicate parcels and invalid rows", () => {
  const rows = parseCarrierCsv("\uFEFF" + [header, first, "", first,
    'ABU-2,delivered,١٠٫٥٠,C2,cash,2026-12-25T10:00:00Z,"سمر\r\nالخليل",',
    "ABU-3,delivered,no", '"unfinished'].join("\r\n"));
  expect(rows.map(r => r.line)).toEqual([2, 4, 5, 7, 8]);
  expect(rows.map(r => r.problem)).toEqual([null, "duplicate_row", null, "bad_row", "bad_row"]);
  expect(rows[0].row).toMatchObject({ amountAgorot: 15000, signedBy: "سمر, الخليل", receiptNumber: 'رقم, "واحد"' });
  expect(rows[2].row?.amountAgorot).toBe(1050);
  expect(parseCarrierCsv(header.replace("amount", "amountAgorot") + "\n" +
    first.replace("150.00", "15000"))[0].row?.amountAgorot).toBe(15000);
});

it("previews carrier-only scope, state errors and duplicate receipts before atomic import", () => {
  const f = fixture();
  for (const parcelId of ["ABU-1", "ABU-2", "ABU-3", "ABU-4"]) {
    f.run(shop, { ...create, submitKey: parcelId, draft: { ...draft, invoiceNumber: parcelId } });
    f.run(dispatch, { type: "assignParcels", parcelIds: [parcelId], assignee: parcelId === "ABU-4"
      ? { kind: "driver", userId: driver } : { kind: "carrier" } });
  }
  const second = { ...row, line: 3, parcelId: "ABU-2", receiptNumber: " a -1 " };
  const third = { ...row, line: 4, parcelId: "ABU-3", amountAgorot: 12000 };
  const rows = [row, second, third, { ...row, parcelId: "ABU-4" }, { ...row, parcelId: "missing" }];
  expect(previewCarrierRows(f.s, user(dispatch), rows.map(preview)).map(p => p.problem))
    .toEqual([null, "duplicate_receipt", "amount_mismatch", "not_found", "not_found"]);
  f.blocked(dispatch, { type: "importCarrierReport", rows }, "duplicate_receipt");
  expect(f.parcel().status).toBe("confirmed");
  f.blocked(dispatch, { type: "importCarrierReport", rows: [row, third] }, "amount_mismatch");
  f.blocked(dispatch, { type: "importCarrierReport", rows: [row, rows[3]] }, "not_found");
  f.run(dispatch, { type: "importCarrierReport", rows: [row, { ...second, outcome: "failed", amountAgorot: 0,
    reason: "wrong_address", receiptNumber: "", signedBy: "" }] });
  expect(f.parcel().proof).toEqual({ signedBy: "سمر", signaturePath: "", at: "2026-12-25T10:00:00.000Z" });
  expect(f.parcel().entries[0].by).toBe("carrier");
  expect(f.parcel("ABU-2").status).toBe("attempt_failed");
  expect(previewCarrierRows(f.s, user(dispatch), [preview({ ...row, parcelId: "ABU-3" })])[0].problem)
    .toBe("duplicate_receipt");
  f.run(dispatch, { type: "startReturn", parcelId: "ABU-2", reason: "Wrong address" });
  f.run(dispatch, { type: "importCarrierReport", rows: [{ ...second, outcome: "returned", amountAgorot: 0,
    receiptNumber: "" }] });
  expect(f.parcel("ABU-2").status).toBe("returned");
  conserved(f.s, f.now);
  const transfer = { type: "recordCarrierTransfer", parcelIds: ["ABU-1"], receivedAgorot: 15000,
    reference: "C-01" } as const;
  f.run(finance, { ...transfer, parcelIds: [...transfer.parcelIds] });
  expect(f.parcel().entries[0].stage).toBe("handed_over");
  f.blocked(finance, { ...transfer, parcelIds: ["ABU-1"], reference: " c-0 1 " }, "duplicate_reference");
  f.run(finance, { type: "matchRemittance", remittanceId: f.s.remittances[0].id });
  expect(f.parcel().money).toBe("reconciled");
  expect(balanceOf(f.parcel()).paidAgorot).toBe(15000);
  expect(ledgerCsv(f.s, user(finance))).toContain('"C-01"');
  conserved(f.s, f.now);
});

it.each(["=1+2", "-1+3", "+123", "@SUM(1,2)", "  =1+1", '="quoted"'])("escapes formula %s in exports", invoiceNumber => {
  const f = fixture();
  f.out({ ...draft, invoiceNumber, buyer: { ...draft.buyer, name: invoiceNumber } });
  for (const output of [statementCsv(f.s, user(shop), "shop-shoes"), manifestCsv(f.s, user(dispatch), driver, window.day)]) {
    expect(output).toContain("\"'" + invoiceNumber.trim().replaceAll('"', '""') + '"');
  }
});

it.each(["delivered", "returned"] as const)("lets finance pay the carrier once for a %s shipment", outcome => {
  const f = fixture();
  f.run(admin, { type: "saveSettings", settings: { ...f.s.settings, returnFeeAgorot: 500 } });
  f.run(shop, create);
  const parcelIds = [row.parcelId];
  f.run(dispatch, { type: "assignParcels", parcelIds, assignee: { kind: "carrier" } });
  if (outcome === "returned") {
    const noCash = { ...row, receiptNumber: "", amountAgorot: 0 };
    f.run(dispatch, { type: "importCarrierReport", rows: [{ ...noCash, outcome: "failed", reason: "wrong_address" }] });
    f.run(dispatch, { type: "startReturn", parcelId: row.parcelId, reason: "Wrong address" });
    f.run(dispatch, { type: "importCarrierReport", rows: [{ ...noCash, outcome }] });
  } else {
    f.run(dispatch, { type: "importCarrierReport", rows: [row] });
    f.run(finance, { type: "recordCarrierTransfer", parcelIds, receivedAgorot: 15000, reference: "CT" });
    const remittanceId = f.s.remittances[0].id;
    f.blocked(finance, { type: "markDriverPaid", remittanceId }, "wrong_status");
    f.run(finance, { type: "matchRemittance", remittanceId });
  }
  const fee = outcome === "returned" ? 500 : 2000;
  expect(overview(f.s, user(finance), f.now)).toMatchObject({ driverEarningsAgorot: fee, driverOwedAgorot: fee });
  expect(f.s.remittances).toMatchObject([{ source: { kind: "carrier" }, status: "matched", driverOwedAgorot: fee }]);
  const mark = { type: "markDriverPaid", remittanceId: f.s.remittances[0].id } as const;
  f.run(finance, mark);
  f.blocked(finance, mark, "wrong_status");
  expect(overview(f.s, user(finance), f.now)?.driverOwedAgorot).toBe(0);
  expect(moneyLedger(f.s, user(finance), { shopId: f.parcel().shopId }).filter(r => r.kind === "driver_payment"))
    .toMatchObject([{ amountAgorot: -fee }]);
  conserved(f.s, f.now);
});

it("removes the collection from both the trip and the CSV when the buyer refuses", () => {
  const f = fixture();
  f.run(shop, create);
  f.run(dispatch, { type: "assignParcels", parcelIds: ["ABU-1"], assignee: { kind: "driver", userId: driver } });
  const due = () => runFor(f.s, user(dispatch), driver, window.day, f.now)!.toCollectAgorot;
  const csv = () => manifestCsv(f.s, user(dispatch), driver, window.day)!.split("\r\n")[1];
  expect(due()).toBe(15000);
  expect(csv()).toMatch(/,"150\.00"$/);
  f.run({ kind: "buyer", token: f.parcel().buyerToken }, { type: "buyerRefuse", reason: "Wrong item" });
  expect(due()).toBe(0);
  expect(csv()).toMatch(/,"0\.00"$/);
});
