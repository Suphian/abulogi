import { describe, expect, it } from "vitest";
import { create, dispatch, draft, fixture, shop, user } from "./fixtures";
import { nextInvoiceFor } from "./merchant";

const phones = "u-shop-phones";
const merchant = user(shop);
// The form sends an empty number until the merchant types their own.
const auto = (submitKey: string) => ({ ...create, submitKey, draft: { ...draft, invoiceNumber: "" } });
const typed = (invoiceNumber: string, submitKey = invoiceNumber) =>
  ({ ...create, submitKey, draft: { ...draft, invoiceNumber } });
const numbers = (f: ReturnType<typeof fixture>) => f.s.parcels.map(p => p.invoiceNumber);

describe("the next invoice number", () => {
  it("continues each shop's own numbers in the sample data", () => {
    const f = fixture(true);
    expect([shop, phones, "u-shop-home"].map(id => nextInvoiceFor(f.s, user(id))))
      .toEqual(["INV-238", "INV-236", "INV-239"]);
  });

  it("starts at 1 and gives two parcels in a row different numbers", () => {
    const f = fixture();
    expect(nextInvoiceFor(f.s, merchant)).toBe("INV-1");
    f.run(shop, auto("one"));
    expect(nextInvoiceFor(f.s, merchant)).toBe("INV-2");
    f.run(shop, auto("two"));
    expect(numbers(f)).toEqual(["INV-1", "INV-2"]);
  });

  it.each([
    [["INV-40", "INV-7"], "INV-41"],
    [[" inv - 0 40 "], "INV-41"],
    [["INV-99", "S-150"], "INV-100"],
    [["S-150", "900", "INV-7-B", "INV-", "#INV-8", "INV-1.5"], "INV-1"],
  ])("after %j it is %s", (used, next) => {
    const f = fixture();
    for (const number of used) f.run(shop, typed(number));
    f.run(shop, auto("next"));
    expect(numbers(f).at(-1)).toBe(next);
  });

  it("does not follow another shop, or reuse a cancelled parcel's number", () => {
    const f = fixture();
    f.run(phones, typed("INV-900"));
    f.run(shop, auto("one"));
    f.run(shop, { type: "cancelParcel", parcelId: "ABU-2", reason: "Change" });
    f.run(shop, auto("two"));
    expect(numbers(f)).toEqual(["INV-900", "INV-1", "INV-2"]);
  });

  it("stays free after numbers too long to count", () => {
    const f = fixture();
    f.run(shop, typed("INV-" + "9".repeat(15)));
    f.run(shop, typed("INV-1" + "0".repeat(15)));
    f.run(shop, typed("INV-" + "9".repeat(40)));
    f.run(shop, auto("one"));
    f.run(shop, auto("two"));
    expect(new Set(numbers(f)).size).toBe(5);
  });

  it("belongs to the person's own shop, whatever else they do", () => {
    const { s } = fixture(true);
    expect(nextInvoiceFor(s, user(dispatch))).toBeNull();
    const users = s.users.map(u => u.id === shop ? { ...u, roles: [...u.roles, "dispatcher" as const] } : u);
    expect(nextInvoiceFor({ ...s, users }, merchant)).toBe("INV-238");
  });
});

describe("numbering an order", () => {
  it("takes the next free number when the one on screen was used meanwhile", () => {
    const f = fixture();
    expect(nextInvoiceFor(f.s, merchant)).toBe("INV-1");
    f.run(shop, typed("INV-1", "another tab"));
    f.run(shop, auto("this tab"));
    expect(numbers(f)).toEqual(["INV-1", "INV-2"]);
  });

  it("creates one parcel when the same form is sent again", () => {
    const f = fixture();
    const first = f.run(shop, auto("form"));
    expect(f.run(shop, auto("form"))).toBe(first);
    // A later order moves the sequence on. The first form must still not get through.
    const second = f.run(shop, auto("later"));
    expect(f.run(shop, auto("form"))).toBe(second);
    expect(numbers(f)).toEqual(["INV-1", "INV-2"]);
  });

  it("keeps a typed number and still refuses a used one", () => {
    const f = fixture();
    f.run(shop, typed("A-7"));
    f.run(shop, auto("one"));
    f.blocked(shop, typed(" a-7 "), "duplicate_invoice");
    f.blocked(shop, typed("INV-1"), "duplicate_invoice");
    expect(numbers(f)).toEqual(["A-7", "INV-1"]);
  });

  // INV-2 is the other parcel's number, and S-9 is free.
  it.each(["", "  ", "INV-1", "INV-2", "S-9"])("keeps the parcel's number when an edit sends %j", invoiceNumber => {
    const f = fixture();
    f.run(shop, auto("one"));
    f.run(shop, auto("two"));
    f.run(shop, { type: "editParcel", parcelId: "ABU-1", draft: { ...draft, invoiceNumber, contents: "Boots" } });
    expect(f.parcel()).toMatchObject({ contents: "Boots", invoiceNumber: "INV-1" });
    expect(nextInvoiceFor(f.s, merchant)).toBe("INV-3");
  });
});
