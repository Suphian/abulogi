import { describe, expect, it } from "vitest";
import { timing } from "./challenge";
import { create, dispatch, draft, driver, fixture, freeze, proof, receipt, shop, window } from "./fixtures";
import type { AppState, Buyer } from "./index";
import { askForCode, checkCode, codeView, type SentCode } from "./recipientCode";
import { showTrackingNumber } from "./trackingNumber";

const minute = 60_000;
type Contacts = Partial<Record<"phone" | "whatsapp" | "email", string>>;

/** A parcel on its way, with a clock that only moves when it is told to. */
function delivery(buyer: Contacts = {}) {
  const f = fixture();
  f.out();
  const { trackingNumber: number, buyerToken } = f.parcel();
  let state: AppState = { ...f.s, parcels: [{ ...f.parcel(), buyer: { ...f.parcel().buyer, ...buyer } as Buyer }] };
  const now = new Date(f.now);
  const env = { ...f.env, now: () => new Date(now) };

  /** Somebody with the tracking number, in a tab of their own. */
  function visitor() {
    let mine: SentCode | null = null;
    return {
      ask(typed = number) {
        const next = askForCode(freeze(state), typed, env);
        state = next.state;
        mine = next.sent ?? mine;
        return next.sent;
      },
      /** Where a right code leads, or why it doesn't. */
      answer(text = mine!.code, typed = number) {
        const next = checkCode(freeze(state), typed, mine?.key ?? "", text, now);
        state = next.state;
        return next.path ?? next.status;
      },
      get mine() { return mine!; },
      get view() { return codeView(state, number, mine)!; },
    };
  }
  return { visitor, now, number, path: "/b/" + buyerToken, before: state,
    wait: (ms: number) => { now.setTime(now.getTime() + ms); },
    edit: (change: (state: AppState) => AppState) => { state = change(state); },
    get state() { return state; } };
}

/** The same length, and never right. */
const wrong = (code: string) => code.replace(/\d/g, digit => String((Number(digit) + 1) % 10));

describe("a code for the recipient", () => {
  it("opens the private page once", () => {
    const d = delivery();
    const v = d.visitor();
    expect(v.ask()!.code).toMatch(/^\d{6}$/);
    expect(v.view).toMatchObject({ code: v.mine.code, last: false });
    expect(v.answer()).toBe(d.path);
    expect(v.answer()).toBe("expired");
    expect(v.view.code).toBe("");
  });

  it("works for five minutes", () => {
    for (const [wait, result] of [[5 * minute - 1, "/b/"], [5 * minute, "expired"]] as const) {
      const d = delivery();
      const v = d.visitor();
      v.ask();
      d.wait(wait);
      expect(v.answer()).toContain(result);
    }
  });

  it("works only for the visitor who asked", () => {
    const d = delivery();
    const [recipient, someone] = [d.visitor(), d.visitor()];
    const { code } = recipient.ask()!;
    expect(someone.view).toMatchObject({ code: "", last: false });
    expect(someone.view.to).toBeUndefined();
    expect(someone.answer(code)).toBe("incorrect");
    expect(recipient.answer()).toBe(d.path);
  });

  it("works only for its own parcel", () => {
    const f = fixture(true);
    const [one, two] = ["ABU-1020", "ABU-1023"].map(id => f.parcel(id).trackingNumber);
    const { state, sent } = askForCode(f.s, one, f.env);
    expect(checkCode(state, two, sent!.key, sent!.code, f.now)).toEqual({ state, status: "expired" });
    expect(codeView(state, two, sent)).toMatchObject({ code: "", last: false });
    expect(checkCode(state, one, sent!.key, sent!.code, f.now)).toMatchObject({ status: "valid" });
  });

  it("is cancelled by a new one, which can be asked for after 30 seconds", () => {
    const d = delivery();
    const [first, later] = [d.visitor(), d.visitor()];
    first.ask();
    d.wait(30_000 - 1);
    for (const v of [first, later]) expect(v.ask()).toBeNull();
    expect(timing(later.view, d.now.getTime()).resendIn).toBe(1);
    d.wait(1);
    expect(later.ask()).not.toBeNull();
    expect(first.view.code).toBe("");
    expect(first.view.to).toBeUndefined();
    expect(first.answer()).toBe("incorrect");
    expect(later.answer()).toBe(d.path);
  });

  it("dies when the contact it went to is corrected", () => {
    const f = fixture();
    f.run(shop, create);
    f.run(dispatch, { type: "confirmParcel", parcelId: "ABU-1", window });
    f.run(dispatch, { type: "assignParcels", parcelIds: ["ABU-1"], assignee: { kind: "driver", userId: driver } });
    const number = f.parcel().trackingNumber;
    const { state, sent } = askForCode(f.s, number, f.env);
    const buyer = { ...f.parcel().buyer, phone: "0599000088" };
    const corrected = { ...state, parcels: [{ ...f.parcel(), buyer }] };
    expect(checkCode(corrected, number, sent!.key, sent!.code, f.now)).toMatchObject({ status: "incorrect" });
    expect(codeView(corrected, number, sent)?.code).toBe("");
    f.now.setTime(f.now.getTime() + minute);
    expect(askForCode(corrected, number, f.env).sent?.to.address).toBe("+970 •• ••• ••88");
  });

  it.each<[Contacts, SentCode["to"]]>([
    [{ phone: "0599000099" }, { channel: "sms", address: "+970 •• ••• ••99" }],
    [{ phone: "0599000099", whatsapp: "+972569000134" }, { channel: "whatsapp", address: "+972 •• ••• ••34" }],
    [{ phone: "", whatsapp: "+962790001256" }, { channel: "whatsapp", address: "+962 •• ••• ••56" }],
    [{ phone: "", email: "Safa.K@Mail.example.test" }, { channel: "email", address: "s•••@m•••.test" }],
  ])("goes where tracking goes, and says so with most of it hidden: %j", (buyer, to) => {
    const v = delivery(buyer).visitor();
    expect(v.ask()!.to).toEqual(to);
    expect(v.view.to).toEqual(to);
  });

  it("is never offered without a driver to contact or a way to reach the recipient", () => {
    const d = delivery();
    const v = d.visitor();
    expect(v.ask(showTrackingNumber(d.number).replaceAll(" ", " - "))).not.toBeNull();
    const { code, key } = v.mine;
    const [p] = d.state.parcels;
    for (const change of [{ assignee: null }, { status: "delivered" }, { buyer: { ...p.buyer, phone: "" } }] as const) {
      const later: AppState = { ...d.state, parcels: [{ ...p, ...change }] };
      expect(askForCode(later, d.number, fixture().env)).toEqual({ state: later, sent: null });
      expect(checkCode(later, d.number, key, code, d.now)).toEqual({ state: later, status: "expired" });
      expect(codeView(later, d.number, v.mine)).toBeNull();
    }
    for (const typed of ["", "482739150648", p.id, p.buyerToken]) {
      expect(askForCode(d.state, typed, fixture().env)).toEqual({ state: d.state, sent: null });
      expect(checkCode(d.state, typed, key, code, d.now)).toEqual({ state: d.state, status: "expired" });
    }
  });
});

describe("limits for the whole delivery", () => {
  it("make everyone wait after five wrong codes, and close it for good after ten", () => {
    const d = delivery();
    const v = d.visitor();
    v.ask();
    for (let i = 0; i < 4; i++) expect(v.answer(wrong(v.mine.code))).toBe("incorrect");
    expect(v.answer(wrong(v.mine.code))).toBe("locked");
    const someone = d.visitor();
    for (const who of [v, someone]) {
      expect(timing(who.view, d.now.getTime()).lockedFor).toBe(300);
      expect(who.ask()).toBeNull();
      expect(who.answer(v.mine.code)).toBe("locked");
      expect(who.view.last).toBe(false);
    }
    d.wait(5 * minute);
    expect(someone.ask()).not.toBeNull();
    for (let i = 0; i < 5; i++) {
      expect(someone.view.last).toBe(false);
      someone.answer(wrong(someone.mine.code));
    }
    for (const later of [0, 5 * minute, 48 * 60 * minute]) {
      d.wait(later);
      for (const who of [v, someone, d.visitor()]) {
        expect(who.view).toMatchObject({ code: "", last: true });
        expect(who.ask()).toBeNull();
        expect(who.answer(someone.mine.code)).toBe("expired");
      }
    }
  });

  it("keep counting wrong codes when a code runs out or was right", () => {
    const d = delivery();
    for (const end of ["ran out", "was right", "ran out"]) {
      const v = d.visitor();
      v.ask();
      for (let i = 0; i < 3; i++) expect(v.answer(wrong(v.mine.code))).toBe("incorrect");
      if (end === "was right") expect(v.answer()).toBe(d.path);
      d.wait(5 * minute);
    }
    const last = d.visitor();
    last.ask();
    expect(last.view.last).toBe(false);
    last.answer(wrong(last.mine.code));
    expect(last.view).toMatchObject({ code: "", last: true });
  });

  it("give five codes in all, and the fifth one still works", () => {
    const d = delivery();
    for (let i = 1; i <= 4; i++) {
      const v = d.visitor();
      expect(v.ask()).not.toBeNull();
      expect(v.view.last).toBe(false);
      // Using one doesn't give another back.
      if (i % 2) expect(v.answer()).toBe(d.path);
      d.wait(30_000);
    }
    const fifth = d.visitor();
    expect(fifth.ask()).not.toBeNull();
    expect(fifth.view).toMatchObject({ code: fifth.mine.code, last: true });
    d.wait(minute);
    expect(d.visitor().ask()).toBeNull();
    expect(fifth.answer()).toBe(d.path);
    d.wait(48 * 60 * minute);
    expect(d.visitor().ask()).toBeNull();
    expect(d.visitor().view).toMatchObject({ code: "", last: true });
  });

  it("belong to one delivery and never touch another", () => {
    const f = fixture(true);
    const [one, two] = ["ABU-1020", "ABU-1023"].map(id => f.parcel(id).trackingNumber);
    let state = f.s;
    for (let i = 0; i < 6; i++) {
      state = askForCode(state, one, f.env).state;
      f.now.setTime(f.now.getTime() + 30_000);
    }
    expect(askForCode(state, one, f.env).sent).toBeNull();
    const other = askForCode(state, two, f.env);
    expect(checkCode(other.state, two, other.sent!.key, other.sent!.code, f.now)).toMatchObject({ status: "valid" });
  });
});

describe("what is kept", () => {
  it("is a count and a seal, never the code, the visitor's key or an address", () => {
    const d = delivery();
    const v = d.visitor();
    v.ask();
    v.answer(wrong(v.mine.code));
    const { recipientCodes, ...rest } = d.state;
    expect(rest).toEqual(d.before);
    expect(recipientCodes).toMatchObject([{ parcelId: "ABU-1", asked: 1, wrong: 1 }]);
    const kept = JSON.stringify(recipientCodes);
    for (const secret of [v.mine.code, wrong(v.mine.code), v.mine.key, "0599000099", d.path.slice(3), "••"]) {
      expect(kept).not.toContain(secret);
    }
  });

  it("opens with data saved before there were codes", () => {
    const d = delivery();
    d.edit(state => ({ ...state, recipientChecks: [{ parcelId: "ABU-1", failures: 5, lockedUntil: "2027-01-01T00:00:00Z" }] }) as AppState);
    const v = d.visitor();
    expect(v.ask()).not.toBeNull();
    expect(v.answer()).toBe(d.path);
  });

  it("leaves a finished delivery alone", () => {
    const f = fixture();
    f.out(draft);
    const number = f.parcel().trackingNumber;
    const { state, sent } = askForCode(f.s, number, f.env);
    f.run(driver, { type: "completeDelivery", parcelId: "ABU-1", receipt, ...proof });
    const done = { ...f.s, recipientCodes: state.recipientCodes };
    expect(checkCode(done, number, sent!.key, sent!.code, f.now)).toEqual({ state: done, status: "expired" });
  });
});
