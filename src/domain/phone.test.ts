import { describe, expect, it } from "vitest";
import { fullNumber, localNumber, mobile, phoneMatches } from "./phone";

describe("typed numbers", () => {
  it.each([
    "0599000001", "599000001", "059 900 0001", "059-900-0001", "(059) 900.0001",
    "+970599000001", "+970 59 900 0001", "+970 (0)59 900 0001", "00970599000001", "970599000001",
    "+972599000001", "+972 59 900 0001", "00972 059 900 0001", "972599000001",
    "٠٥٩٩٠٠٠٠٠١", "+٩٧٠ ٥٩ ٩٠٠ ٠٠٠١", "۰۵۹۹۰۰۰۰۰۱",
    // What a chat app or a web page adds when a number is copied from it.
    "\u2066+970 59 900 0001\u2069", "\u200e059\u00a0900\u20110001\u200f", "059\u2013900\u20130001",
  ])("reads %j as the same person", text => {
    expect(mobile(text)).toBe("0599000001");
  });

  it("keeps the code apart from the person, with +970 as the default", () => {
    expect(fullNumber("059 900 0001")).toBe("+970599000001");
    expect(fullNumber("+970 59 900 0001")).toBe("+970599000001");
    expect(fullNumber("00972 59 900 0001")).toBe("+972599000001");
    expect(fullNumber("972569000001")).toBe("+972569000001");
  });

  it("accepts Israeli mobile numbers, which only exist under +972", () => {
    for (const prefix of ["050", "051", "052", "053", "054", "055", "058"]) {
      const local = prefix + "0000001";
      const abroad = local.slice(1);
      for (const text of [local, "+972" + abroad, "00972" + local]) {
        expect(mobile(text), text).toBe(local);
        expect(fullNumber(text), text).toBe("+972" + abroad);
      }
      expect(mobile("+970" + abroad), prefix).toBeNull();
    }
    for (const text of ["0570000001", "+972570000001", "+970570000001"]) expect(mobile(text), text).toBeNull();
  });

  it("allows Jordan for WhatsApp only, and only with its code", () => {
    for (const text of ["+962 79 000 0001", "00962 079 000 0001", "962790000001"]) {
      expect(fullNumber(text), text).toBe("+962790000001");
      expect(localNumber(text), text).toBe("0790000001");
      expect(mobile(text), text).toBeNull();
    }
    for (const text of ["0790000001", "+970790000001", "+962740000001", "+962599000001"]) {
      expect(fullNumber(text), text).toBeNull();
    }
  });

  it("refuses anything else", () => {
    for (const text of ["", " ", "0", "05990001", "05990000012", "022220000", "+965599000001", "+599000001",
      "00599000001", "059900000a", "a@abulogi.example"]) {
      expect(mobile(text), text).toBeNull();
      expect(fullNumber(text), text).toBeNull();
    }
  });
});

describe("searching for a number", () => {
  it.each([
    "0599000001", "599000001", "059 900 0001", "59 900 0001", "059-900-0001", "٠٥٩ ٩٠٠ ٠٠٠١",
    "+970599000001", "+970 59 900 0001", "00970 59 900 0001", "970599000001", "970 59 900 0001", "+972 (0)59 900 0001",
    // Before it is complete.
    "05", "059", "59 9", "59 900", "+970 5", "+97059 9", "00970 59", "970 59 900", "900 0001", "0001",
  ])("finds it by %j", query => {
    expect(phoneMatches(query, undefined, "0599000001")).toBe(true);
  });

  it.each(["", " ", "5", "058", "+970 56", "059 900 0002", "599000012", "97", "970", "+", "059a", "ABU-0599"])(
    "does not find it by %j", query => {
      expect(phoneMatches(query, "0599000001")).toBe(false);
    });

  it("finds a WhatsApp number from another country, and nothing in an unusable one", () => {
    for (const query of ["+962 79", "079 000", "790000001", "00962790000001"]) {
      expect(phoneMatches(query, "0599000001", "+962790000001"), query).toBe(true);
    }
    expect(phoneMatches("0599", "0599", "", undefined)).toBe(false);
  });
});
