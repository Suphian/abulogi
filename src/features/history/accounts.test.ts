import { expect, it } from "vitest";
import { admin, fixture, owner, user } from "@/domain/fixtures";
import { personFor } from "@/domain/identity";
import { historyRows } from "./rows";

const dura = { en: "Dura", ar: "دورا" };

it("records new accounts, approvals and bank details in both languages", () => {
  const f = fixture();
  f.run({ kind: "visitor", phone: "0599000097" }, { type: "signUp", name: "نبيل",
    account: { kind: "driver", vehicle: "car", areaIds: ["dura"] } });
  f.run({ kind: "visitor", phone: "+972599000098" }, { type: "signUp", name: "هدى",
    account: { kind: "merchant", shopName: "مكتبة هدى",
      pickup: { name: { en: "Store", ar: "المتجر" }, locality: dura, landmark: "بجانب المخبز" } } });
  const nabil = personFor(f.s.users, "0599000097")!, huda = personFor(f.s.users, "0599000098")!;
  f.run(admin, { type: "declineDriver", userId: nabil.id });
  f.run(admin, { type: "approveDriver", userId: nabil.id });
  const shop = f.s.shops.find(s => s.id === huda.shopId)!;
  f.run(admin, { type: "saveShop", shop: { ...shop, phone: "0569000098" } });
  f.run(huda.id, { type: "addPayoutAccount", bank: "Demo Bank", last4: "4321" });

  const [bank, saved, approved, declined, second, first] = historyRows(f.s, user(owner), "ar");
  expect(first.sentence).toContain("نبيل");
  expect(second.sentence).toContain("هدى");
  expect(declined.sentence).toContain("نبيل");
  expect(approved.sentence).not.toBe(declined.sentence);
  for (const number of ["0599000098", "+972599000098"]) expect(saved.before).toContain(number);
  expect(saved.after).toContain("0569000098");
  expect(bank.sentence).toContain("مكتبة هدى");
  expect(bank.before).toBe("غير محدد");
  expect(bank.after).toContain("4321");
  for (const row of [bank, saved, approved, declined, second, first]) {
    expect([row.sentence, row.before, row.after].join(" ")).not.toMatch(/[a-z{}]|غير مكتملة/i);
  }
  expect(historyRows(f.s, user(owner), "en").map(r => r.sentence)).toEqual([
    "هدى (Merchant) added bank details for shop مكتبة هدى", "Rami (Admin) saved the details for shop مكتبة هدى",
    "Rami (Admin) approved نبيل (Driver)", "Rami (Admin) declined نبيل (Driver)",
    "هدى (Merchant) created an account", "نبيل (Driver) created an account",
  ]);
});
