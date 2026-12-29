import { describe, expect, it } from "vitest";
import { formatBox, formatDay, formatMoney, formatRelative, formatTime, formatWeight, formatWindow } from "./format";

describe.each(["en", "ar"] as const)("%s formatting", (lang) => {
  it("keeps the shekel sign and Western digits, showing agorot only when needed", () => {
    expect(formatMoney(15_000, lang)).toBe("₪150");
    expect(formatMoney(15_050, lang)).toBe("₪150.50");
    expect(formatMoney(1, lang)).toBe("₪0.01");
    expect(formatMoney(0, lang)).toBe("₪0");
    expect(formatMoney(-123_456, lang)).toBe("-₪1,234.56");
  });

  it("shows whole grams as kilograms, and a box as its size and weight", () => {
    const kg = lang === "ar" ? "كغم" : "kg";
    expect([900, 7000, 1125, 30_000].map(grams => formatWeight(grams, lang)))
      .toEqual(["0.9", "7", "1.125", "30"].map(number => number + " " + kg));
    const small = lang === "ar" ? "صغير" : "Small";
    expect(formatBox({ size: "small", weightGrams: 900 }, lang)).toBe(small + " · 0.9 " + kg);
    expect(formatBox({ size: "small" }, lang)).toBe(small);
  });

  it("uses the Hebron calendar across midnight in winter and summer", () => {
    const winter = "2026-12-25T22:10:00Z";
    const summer = new Date("2026-06-25T21:30:00Z");
    expect(formatDay(winter, lang)).toBe(lang === "ar" ? "السبت، 26 كانون الأول" : "Sat 26 Dec");
    expect(formatTime(winter, lang)).toBe("00:10");
    expect(formatDay(summer, lang)).toBe(lang === "ar" ? "الجمعة، 26 حزيران" : "Fri 26 Jun");
    expect(formatTime(summer, lang)).toBe("00:30");
  });

  it("leaves local clock times alone and preserves the order of a delivery window", () => {
    const window = { day: "2026-12-26", from: "10:00", to: "13:00" };
    expect(formatTime(window.from, lang)).toBe("10:00");
    expect(formatWindow(window, lang)).toBe(lang === "ar"
      ? "السبت، 26 كانون الأول، \u206610:00–13:00\u2069"
      : "Sat 26 Dec, 10:00–13:00");
  });

  it("formats times relative to a supplied clock, including Arabic dual forms", () => {
    const now = new Date("2026-12-26T10:00:00Z");
    expect(formatRelative(now, now, lang)).toBe(lang === "ar" ? "الآن" : "now");
    expect(formatRelative("2026-12-26T09:57:00Z", now, lang)).toBe(lang === "ar" ? "قبل 3 دقائق" : "3 minutes ago");
    expect(formatRelative("2026-12-26T12:00:00Z", now, lang)).toBe(lang === "ar" ? "خلال ساعتين" : "in 2 hours");
    expect(formatRelative("2026-12-25T10:00:00Z", now, lang)).toBe(lang === "ar" ? "أمس" : "yesterday");
  });
});
