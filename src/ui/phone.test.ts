import { describe, expect, it } from "vitest";
import { editPhone, phoneCode, phoneText, phoneValue, readPhone, readPhoneOrEmail, type Phone, type PhoneCode } from "./phone";

const codes: PhoneCode[] = ["970", "972"];
const all: PhoneCode[] = ["970", "972", "962"];
const empty: Phone = { code: "970", text: "" };

const read = (text: string, code: PhoneCode = "970", from = codes) => readPhone(text, code, from);
const shown = (phone: Phone, from = codes) => "+" + phoneCode(phone, from) + " " + phone.text;

// Drives the field one key at a time. "|" marks the caret.
function keys(start: string, code: PhoneCode, ...presses: string[]) {
  let phone: Phone = { code, text: start.replace("|", "") };
  let caret = start.indexOf("|");
  for (const key of presses) {
    const { text } = phone;
    const back = key === "Backspace", del = key === "Delete";
    const from = back ? Math.max(0, caret - 1) : caret;
    const raw = text.slice(0, from) + (back || del ? "" : key) + text.slice(del ? caret + 1 : caret);
    const next = editPhone(phone, raw, from + (back || del ? 0 : key.length), codes,
      back ? "deleteContentBackward" : del ? "deleteContentForward" : "insertText");
    phone = { code: next.code, text: next.text };
    caret = next.caret;
  }
  return { ...phone, text: phone.text.slice(0, caret) + "|" + phone.text.slice(caret) };
}

const forms: [string, PhoneCode][] = [
  ["0599000001", "970"], ["599000001", "970"], ["970599000001", "970"], ["00970 599 000 001", "970"],
  ["+970 59 900 0001", "970"], ["+970 (0)59-900-0001", "970"], ["059-900-0001", "970"], ["(059) 900 0001", "970"],
  ["٠٥٩ ٩٠٠ ٠٠٠١", "970"], ["۵۹۹۰۰۰۰۰۱", "970"], ["+٩٧٠٥٩٩٠٠٠٠٠١", "970"],
  ["+972-59-900-0001", "972"], ["00972 059 900 0001", "972"], ["972599000001", "972"],
];

describe("writing a number", () => {
  it("groups it digit by digit and never keeps the leading 0", () => {
    const steps = ["", "5", "59", "59 9", "59 90", "59 900", "59 900 0", "59 900 00", "59 900 000", "59 900 0001"];
    let phone = empty;
    [..."0599000001"].forEach((digit, i) => {
      phone = read(phone.text + digit);
      expect(phone).toEqual({ code: "970", text: steps[i] });
    });
  });

  it.each(forms)("gives the same result for %j, typed or pasted", (form, code) => {
    for (const picked of codes) {
      // Only a number with its own code changes the picked one.
      const expected = /97[02]|٩٧٠/.test(form) ? code : picked;
      expect(read(form, picked)).toEqual({ code: expected, text: "59 900 0001" });
      expect(keys("|", picked, ...form)).toEqual({ code: expected, text: "59 900 0001|" });
    }
  });

  it("reads numbers copied from a chat or a link", () => {
    for (const text of ["\u2066059\u00a0900\u20110001\u2069", "tel:+970599000001", "Phone: 059.900.0001 "]) {
      expect(read(text).text, text).toBe("59 900 0001");
    }
  });

  it("shows landlines their own way and leaves unusual numbers ungrouped", () => {
    expect(read("022220000").text).toBe("2 222 0000");
    expect(shown(read("97022220000", "972"))).toBe("+970 2 222 0000");
    expect(read("1800123456").text).toBe("1800123456");
    expect(read("0599000001234").text).toBe("59 900 0001234");
    expect(keys("59 9|", "970", "a", "0").text).toBe("59 90|");
  });

  it("moves a typed code into the picker as soon as it is complete", () => {
    expect(keys("|", "970", ..."+972")).toEqual({ code: "972", text: "|" });
    expect(keys("|", "970", ..."00972")).toEqual({ code: "970", text: "9 72|" });
    expect(keys("|", "970", ..."0097252")).toEqual({ code: "972", text: "52|" });
    expect(keys("|", "972", ..."+97")).toEqual({ code: "972", text: "+97|" });
    expect(keys("|59 900 0001", "970", ..."+972")).toEqual({ code: "972", text: "|59 900 0001" });
  });

  it("leaves a code that is not offered where the person can see it", () => {
    expect(read("+962 79 000 0001").text).toBe("+962790000001");
    expect(shown(read("+962 79 000 0001", "970", all), all)).toBe("+962 79 000 0001");
    expect(shown(read("079 000 0001", "962", all), all)).toBe("+962 79 000 0001");
  });
});

describe("the code", () => {
  it("follows numbers that exist under one code only, and comes back after a typo", () => {
    const typo = keys("|", "970", ..."052");
    expect(phoneCode({ ...typo, text: "52" }, codes)).toBe("972");
    const fixed = keys("52|", typo.code!, "Backspace", "9");
    expect(phoneCode({ ...fixed, text: "59" }, codes)).toBe("970");
    // Neither can be chosen for a number it does not have.
    expect(shown({ code: "970", text: "52 000 0001" })).toBe("+972 52 000 0001");
    expect(shown({ code: "962", text: "59 900 0001" }, all)).toBe("+970 59 900 0001");
    expect(shown({ code: "970", text: "79 000 0001" }, all)).toBe("+962 79 000 0001");
  });

  it("is only part of the saved number when it is not the usual one", () => {
    const value = (text: string, code: PhoneCode = "970", from = codes) => phoneValue({ code, text }, from);
    expect(value("59 900 0001")).toBe("0599000001");
    expect(value("59 900 0001", "972")).toBe("+972599000001");
    expect(value("52 000 0001")).toBe("+972520000001");
    expect(value("79 000 0001", "970", all)).toBe("+962790000001");
    expect(value("2 222 0000")).toBe("022220000");
    expect(value("+962790000001")).toBe("+962790000001");
    expect(value("", "972")).toBe("");
    expect(value("1800123456", "972")).toBe("1800123456");
  });

  it("reads its own value back", () => {
    for (const text of ["0599000001", "+972599000001", "+972520000001", "059", "+9725", "022220000", "+97", ""]) {
      expect(phoneValue(read(text), codes), text).toBe(text);
    }
  });
});

describe("the caret", () => {
  it("stays beside the digit that was typed or deleted", () => {
    expect(keys("59 9|00 0001", "970", "Backspace").text).toBe("59| 000 001");
    expect(keys("59 9|00 0001", "970", "Backspace", "8").text).toBe("59 8|00 0001");
    expect(keys("59 900| 0001", "970", "Backspace").text).toBe("59 90|0 001");
    expect(keys("5|9 900 0001", "970", "Delete").text).toBe("5|9 000 001");
    expect(keys("59 900 |001", "970", "0").text).toBe("59 900 0|001");
    expect(keys("59| 000 001", "970", "9").text).toBe("59 9|00 0001");
    expect(keys("59 900 0001|", "970", "Backspace", "2").text).toBe("59 900 0002|");
    expect(keys("|59 900 0001", "970", "0").text).toBe("|59 900 0001");
  });

  it("deletes a digit, not only the space beside it", () => {
    expect(keys("59 |900 0001", "970", "Backspace").text).toBe("5|9 000 001");
    expect(keys("59| 900 0001", "970", "Delete").text).toBe("59| 000 001");
    expect(keys("59 9|", "970", "Backspace", "Backspace").text).toBe("5|");
    expect(keys("59 |9", "970", "Backspace").text).toBe("5|9");
    expect(keys("59| 9", "970", "Delete").text).toBe("59|");
  });

  it("can empty the field from either end", () => {
    expect(keys("59 900 0001|", "972", ...Array(9).fill("Backspace"))).toEqual({ code: "972", text: "|" });
    expect(keys("|2 222 0000", "970", ...Array(8).fill("Delete")).text).toBe("|");
  });
});

describe("a box for an email or a phone", () => {
  function type(text: string) {
    let phone: Phone = { text: "" };
    for (const key of text) phone = readPhoneOrEmail(phone.text + key, phone, codes);
    return phone;
  }

  it.each(["sameer@abulogi.example", "0599000001@example.test", "059-9000001@example.test", "5star@example.test",
    "599000001@example.test", "970599000001@example.test", "059.a@example.test", "972a@example.test",
    " spaced@example.test", "+1@example.test", "a b", "0", "05", "59900000", "1700"])(
    "never changes %j", email => {
      for (const phone of [type(email), readPhoneOrEmail(email, { text: "" }, codes)]) {
        expect(phone.code).toBeUndefined();
        expect(phone.text).toBe(email);
        expect(phoneValue(phone, codes)).toBe(email);
        // Leaving the box reads it again.
        expect(readPhoneOrEmail(phone.text, phone, codes).text).toBe(email);
      }
    });

  it.each(forms)("takes %j as a phone, typed or pasted", (form, code) => {
    for (const phone of [type(form), readPhoneOrEmail(form, { text: "" }, codes)]) {
      expect(phone).toMatchObject({ code, text: "59 900 0001" });
      expect(phoneValue(phone, codes)).toBe(code === "970" ? "0599000001" : "+972599000001");
    }
  });

  it("groups a phone while it is typed", () => {
    expect(type("059")).toMatchObject({ code: "970", text: "59" });
    expect(type("0599").text).toBe("59 9");
    expect(type("+97259")).toMatchObject({ code: "972", text: "59" });
  });

  it("starts over when the box is emptied or replaced", () => {
    const phone = type("0599000001");
    expect(readPhoneOrEmail("", phone, codes)).toEqual({ text: "" });
    expect(readPhoneOrEmail("s", phone, codes)).toEqual({ text: "s" });
    expect(readPhoneOrEmail("5star@example.test", phone, codes)).toEqual({ text: "5star@example.test" });
    expect(readPhoneOrEmail("0569000002", phone, codes)).toMatchObject({ code: "970", text: "56 900 0002" });
  });

  it("leaves the caret alone in an email and keeps it in place in a phone", () => {
    const edit = (before: Phone, raw: string, caret: number, inputType = "insertText") =>
      editPhone(before, raw, caret, codes, inputType, true);
    const back = "deleteContentBackward";
    expect(edit({ text: "sameer@abulogi.example" }, "samer@abulogi.example", 3, back))
      .toMatchObject({ text: "samer@abulogi.example", caret: 3 });
    expect(edit({ text: "sameer1@b.c" }, "samer1@b.c", 3, back)).toMatchObject({ text: "samer1@b.c", caret: 3 });
    expect(edit({ text: "a 1@b.c" }, "a 2@b.c", 3)).toMatchObject({ text: "a 2@b.c", caret: 3 });
    expect(edit({ text: "05" }, "059", 3)).toMatchObject({ code: "970", text: "59", caret: 2 });
    expect(edit(type("059000001"), "59 9000 001", 4)).toMatchObject({ text: "59 900 0001", caret: 4 });
    expect(edit(type("0599000001"), "59 900 0001@", 12)).toMatchObject({ text: "0599000001@", caret: 11 });
  });
});

describe("showing a number", () => {
  it("writes every form the same way", () => {
    for (const value of ["0599000001", "+970599000001", "00970599000001", "059 900 0001", "٠٥٩٩٠٠٠٠٠١"]) {
      expect(phoneText(value), value).toBe("+970 59 900 0001");
    }
    expect(phoneText("+972599000001")).toBe("+972 59 900 0001");
    expect(phoneText("0520000001")).toBe("+972 52 000 0001");
    expect(phoneText("+962790000001")).toBe("+962 79 000 0001");
    expect(phoneText("022220000")).toBe("+970 2 222 0000");
  });

  it("leaves everything else alone", () => {
    for (const value of ["", "buyer@example.test", "ABU-1020", "10:00", "₪150", "1234", "059", "1700123456", "20261228", "599000001"]) {
      expect(phoneText(value)).toBe(value);
    }
  });
});
