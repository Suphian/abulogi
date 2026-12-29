import { describe, expect, it } from "vitest";
import { createSeedState, parcelFor, parseShekels, payoutsFor, type User } from "@/domain";
import { amountInput, csv, expiring, lineAmounts, matches, names, startDay, totals, value, westernDigits } from "./helpers";

describe("Office views", () => {
  it("keeps the first and last calendar day across month, year and clock changes", () => {
    expect(startDay("2026-01-02", 7)).toBe("2025-12-27");
    expect(startDay("2024-03-01", 30)).toBe("2024-02-01");
    expect(startDay("2026-10-24", 1)).toBe("2026-10-24");
  });

  it("excludes expired, accepted and distant invitations", () => {
    const now = new Date("2026-12-25T11:00:00Z");
    const user: User = { id: "test", roles: ["admin"], name: { en: "A", ar: "أ" }, sessions: [], status: "invited" };
    const soon = { ...user, inviteExpiresAt: "2026-12-27T11:00:00Z" };
    expect(expiring(user, now)).toBe(false);
    expect(expiring(soon, now)).toBe(true);
    expect(expiring({ ...soon, status: "active" }, now)).toBe(false);
    expect(expiring({ ...soon, inviteExpiresAt: now.toISOString() }, now)).toBe(false);
    expect(expiring({ ...soon, inviteExpiresAt: "2026-12-27T11:00:01Z" }, now)).toBe(false);
  });

  it("finds names, references and roles across both languages", () => {
    expect(matches(" أبو  aBu-1 ", "ABU-1012", undefined, "أبو")).toBe(true);
    expect(matches("ABU-42", "ABU-1012")).toBe(false);
    expect(matches("", "ABU-1012")).toBe(true);
  });

  it("preserves whole agorot and trims bilingual fields", () => {
    for (const amount of [0, 1, 10, 100, 52359, 89999]) expect(parseShekels(amountInput(amount))).toBe(amount);
    expect(westernDigits("٣١٫۵۱")).toBe("31.51");
    expect(westernDigits("35,125")).toBe("35.125");
    const data = new FormData();
    data.set("townEn", " Hebron ");
    data.set("townAr", " الخليل ");
    expect(names(data, "town")).toEqual({ en: "Hebron", ar: "الخليل" });
    expect(value(data, "missing")).toBe("");
  });

  it("quotes text, protects formula-like cells and preserves negative numbers", () => {
    expect(csv([['a,"b"', "سطر\nآخر", undefined], ["=1", "  +7", "-1", "@x", -4.5]]))
      .toBe('\uFEFF"a,""b""","سطر\nآخر",""\r\n"\'=1","\'  +7","\'-1","\'@x",-4.5');
  });

  it("keeps later refunds out of the paid batch and itemizes them separately", () => {
    let i = 0;
    const state = createSeedState({ now: () => new Date("2026-12-25T11:00:00Z"), newId: () => "id-" + ++i });
    const actor = { kind: "user", userId: "u-finance" } as const;
    const batches = payoutsFor(state, actor).filter(p => p.status === "paid");
    const line = batches.flatMap(b => b.lines).find(l => parcelFor(state, actor, l.parcelId)!.entries.some(e => e.kind === "refund"))!;
    const parcel = parcelFor(state, actor, line.parcelId)!;
    const original = lineAmounts(parcel, line);
    expect(original.refunds).toBe(0);
    expect(original.collected).toBe(line.collectedAgorot);
    const refund = parcel.entries.find(e => e.kind === "refund")!;
    const later = lineAmounts(parcel, { ...line, feeAgorot: 0, serviceFeeAgorot: 0, entryIds: [refund.id], netAgorot: -refund.amountAgorot });
    expect(totals([original, later])).toEqual({
      collected: line.collectedAgorot, refunds: refund.amountAgorot,
      fee: line.feeAgorot, serviceCharge: line.serviceFeeAgorot, net: line.netAgorot - refund.amountAgorot,
    });
    expect(totals([]).net).toBe(0);
  });
});
