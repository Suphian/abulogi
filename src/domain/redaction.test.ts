import { expect, it } from "vitest";
import { hideCopies, maskMessage } from "./redaction";

const person = { phone: "0569000456", whatsapp: "0599000123", email: "buyer.1@example.test" };
const clean = (text: string) => hideCopies(text, [person]);

it("keeps a second mobile prefix inside one number from swallowing the next time", () => {
  expect(maskMessage("Building 72, 059/599/1234, 14:30")).toBe("Building 72, …, 14:30");
});

it("also handles spaced and disguised landlines without joining nearby amounts and dates", () => {
  for (const number of ["02 900 0123", "٠٢/٩٠٠/٠١٢٣", "０２\u200b９００—０１２３"]) {
    const text = "Call " + number + " by 15:30";
    expect(maskMessage(text)).toBe("Call … by 15:30");
    expect(hideCopies(text, [{ phone: "029000123" }])).toBe("Call … by 15:30");
  }
  for (const other of ["₪ 1,250.00, 15:30", "INV-202612-1234", "12:00 31.12.2026", "ABU-1020, 2026-12-29"]) {
    expect(maskMessage(other)).toBe(other);
  }
});

it("removes local and international numbers with arbitrary short separators in messages and copies", () => {
  for (const gap of ["/", "_", "—", ",", "·", "\u200b", "\u2066", "\u200f",
    "\n", "\r\n", " (", "‐", "‑", "–", " / ", "‏، ", "🟢", "\u00ad"]) {
    for (const phone of ["0569000456", "+972569000456", "00970569000456", "599000123"]) {
      const text = "Gate 7 • " + [...phone].join(gap) + " • 14:30";
      for (const fn of [clean, maskMessage]) expect(fn(text), text).toBe("Gate 7 • … • 14:30");
    }
  }
});

it("still catches a number padded with a long run of separators", () => {
  for (const gap of [" ".repeat(5), " ".repeat(30), "-".repeat(6), ". . . ", "\u200b".repeat(12), "\n\n\n\n\n\n", " — / — "]) {
    for (const phone of ["0569000456", "+972569000456", "00970569000456", "569000456"]) {
      const text = "Gate " + [...phone].join(gap) + " • 14:30";
      for (const fn of [clean, maskMessage]) expect(fn(text), text).toBe("Gate … • 14:30");
    }
  }
  const started = performance.now();
  maskMessage("+".repeat(20_000) + "5 ".repeat(5_000));
  expect(performance.now() - started).toBeLessThan(1_000);
});

it("doesn't let a word or a time in front excuse a phone number", () => {
  for (const word of ["flat", "Unit", "order", "ref:", "Invoice #", "building", "₪", "ILS", "مبنى", "رقم الفاتورة"]) {
    for (const phone of ["569000456", "0569000456", "+972 56 900 0456", "970569000456", "00972569000456", "02 900 0123"]) {
      expect(maskMessage(word + " " + phone), word + " " + phone).toBe(word + " …");
    }
  }
  for (const [text, shown] of [["flat 3, 02 900 0123", "flat 3, …"], ["ABU-1020 02 900 0123", "ABU-1020 …"],
    ["order 7" + " ".repeat(20) + "02 900 0123", "order 7" + " ".repeat(20) + "…"], ["flat 56 9:00 0456", "flat …"],
    ["Call 12:56 9:00 0456", "Call 12:…"], ["ABU-599000123", "ABU-…"], ["INV-2026-569000456", "INV-2026-…"],
    ["INV-2026-569-000456", "INV-2026-…"], ["flat 3-0569-000456", "flat 3-…"], ["flat 3-02-9000123", "flat 3-…"],
    ["INV-3-02-9000123", "INV-…"], ["Order 120569000456", "Order 12…"], ["05:69 00:04:56", "…"], ["₪56 ₪9000456", "₪…"],
    ["₪56.9000456", "₪…"], ["56/90/00456", "…"]]) {
    expect(maskMessage(text), text).toBe(shown);
  }
  expect(maskMessage("Call 12:569000456")).toBe("Call 12:…");
  expect(maskMessage("Call 12:56 900 0456")).toBe("Call 12:…");
});

it("always hides a number on file, even disguised as prices, times or references", () => {
  for (const text of ["₪56 ₪9000 ₪456", "₪569,000 ₪456", "0 56:9 00:04:56", "flat 56 9:00 04:56", "INV-2026-05 69 000456", "ABU-3-0569/000456"]) {
    expect(clean(text).replace(/\D/g, ""), text).not.toMatch(/569000456/);
  }
  const line = [{ phone: "029000123" }];
  for (const text of ["02 900 01:23", "INV-2026-02 900 0123", "ABU-3-02/9000123"]) {
    expect(hideCopies(text, line).replace(/\D/g, ""), text).not.toMatch(/29000123/);
  }
});

it("normalizes compatibility forms and all decimal scripts without changing nearby text", () => {
  const original = "🛻 ① Ａ ﷽ e\u0301 ";
  for (const zero of [0x660, 0x6f0, 0x966, 0xe50, 0xff10, 0x1d7ce, 0x104a0, 0x1e950]) {
    const digits = [...person.phone].map(d => String.fromCodePoint(zero + Number(d)));
    const text = original + digits.join("·") + "：ＢＵＹＥＲ．１＠ｅｘａｍｐｌｅ．ｔｅｓｔ! ４２";
    for (const fn of [clean, maskMessage]) expect(fn(text)).toBe(original + "…：…! ４２");
  }
  expect(clean("Shop 0599000001, 0569000456")).toBe("Shop 0599000001, …");
});

it("preserves amounts, dates, times, parcel and invoice references and building numbers", () => {
  for (const text of ["₪1,250.00", "₪ 123,456,789.50", "29/12/2026 10:15", "2026-12-29 09:30–11:45",
    "2026-12-29T09:30:00.000Z", "15:59:00 2026-12-29", "ABU-1234567890", "INV-2026-123456", "Invoice 1234567890",
    "Order 123456789012, flat 3", "INV-202612-1234 at 9:30", "INV-202612-0012, 9:30", "₪56.00 + ₪150.00 = ₪206.00", "05/9/2026 3:45", "Building 56, 29/12/2026", "₪ 569,123.45 at 10:00",
    "Building 72, floor 3, flat 56", "15:59, 16:30, 17:00", "15:56 29/12/2026", "المبنى ٣، الساعة ١٢:٣٠", "ABU-1020 12:30 29/12/2026"]) {
    expect(maskMessage(text)).toBe(text);
    expect(clean(text)).toBe(text);
  }
  expect(maskMessage("Gate 7 056/900/0456 building 56")).toBe("Gate 7 … building 56");
  expect(maskMessage("056 abc 900 0456")).toBe("056 abc 900 0456");
});

// Israeli and Jordanian mobiles, and a WhatsApp number that isn't the phone. Both are saved on real orders.
const abroad = { phone: "0520000001", whatsapp: "+962790000001" };
const typed = {
  israel: ["0520000001", "520000001", "052 000 0001", "+972 52-000-0001", "00972520000001", "972 (0)52 000 0001", "٠٥٢٠٠٠٠٠٠١"],
  jordan: ["0790000001", "790000001", "079 000 0001", "+962 79-000-0001", "00962790000001", "962 (0)79 000 0001", "+٩٦٢ ٧٩ ٠٠٠ ٠٠٠١"],
};

it("hides a number from another country in every spelling, on file or typed", () => {
  for (const phone of [...typed.israel, ...typed.jordan]) {
    const text = "Gate 7 • " + phone + " • 14:30";
    for (const fn of [maskMessage, (value: string) => hideCopies(value, [abroad])]) expect(fn(text), text).toBe("Gate 7 • … • 14:30");
  }
  for (const text of ["₪52 ₪0000 ₪001", "flat 52 0:00 00:01", "INV-2026-05 20 000001", "₪79 ₪0000 ₪001", "ABU-3-079/0000001"]) {
    expect(hideCopies(text, [abroad]).replace(/\D/g, ""), text).not.toMatch(/(?:52|79)0000001/);
  }
  expect(hideCopies("0520000002, 0790000002, 0590000001", [abroad])).toBe("0520000002, 0790000002, 0590000001");
});

it("doesn't let a word excuse a foreign number, or leave the end of a second one", () => {
  for (const word of ["flat", "order", "ref:", "مبنى"]) {
    for (const phone of [...typed.israel, ...typed.jordan].filter(phone => !/[ (]/.test(phone))) {
      expect(maskMessage(word + " " + phone), word + " " + phone).toBe(word + " …");
    }
  }
  expect(maskMessage("0520000001 0790000001 or +962790000002")).toBe("… … or …");
  for (const text of ["52 000 0001 79 000 0001", "1, 2, 3, 4, 1, 2, 3 • 02 900 0123"]) expect(maskMessage(text), text).toBe("…");
});

it("keeps dates, times and prices that start like a foreign mobile", () => {
  for (const text of ["05/01/2027 10-12", "Come 05/01/2027 at 10:30", "floor 5, 29/12/2026 10:00", "07/08/2026 9:30–11:45",
    "10, 5/12/2026 10:00", "₪520.00 + ₪79.00", "Order 7912345, flat 52", "52, 58, 79", "2026-05-20 09:00"]) {
    expect(maskMessage(text)).toBe(text);
    expect(hideCopies(text, [abroad])).toBe(text);
  }
});
