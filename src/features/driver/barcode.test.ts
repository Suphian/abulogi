import { describe, expect, it } from "vitest";
import { code39 } from "@/components/code39";
import { printedId, scanBars } from "./barcode";

// Independent Code 39 reference widths for *ABU-1020*. 1 = wide.
const reference = [0x094, 0x109, 0x049, 0x181, 0x085, 0x121, 0x034, 0x061, 0x034, 0x094];

function label(symbols: string[], vertical = false, reverse = false) {
  const line = Array<number>(20).fill(215);
  for (const symbol of symbols) {
    [...symbol].forEach((width, i) => {
      line.push(...Array(width === "w" ? 6 : 2).fill(i % 2 ? 215 : 40));
    });
    line.push(215, 215);
  }
  line.push(...Array(20).fill(215));
  if (reverse) line.reverse();
  const width = vertical ? 200 : line.length;
  const height = vertical ? line.length : 200;
  const data = new Uint8ClampedArray(width * height * 4).fill(255);
  for (let i = 0; i < width * height; i++) {
    const x = i % width;
    const y = Math.floor(i / width);
    const cross = vertical ? x : y;
    if (cross >= 129 && cross <= 150) data.fill(line[vertical ? y : x], 4 * i, 4 * i + 3);
  }
  return { data, width, height };
}

describe("parcel barcode reader", () => {
  it("reads the standard Code 39 widths in either direction and orientation", () => {
    const symbols = reference.map(n => n.toString(2).padStart(9, "0").replaceAll("0", "n").replaceAll("1", "w"));
    expect(symbols).toEqual([..."*ABU-1020*"].map(c => code39[c]));
    for (const vertical of [false, true]) for (const reverse of [false, true]) {
      expect(scanBars(label(symbols, vertical, reverse))).toBe("ABU-1020");
    }
  });

  it("supports every digit, rejecting incomplete labels, unknown prefixes and low contrast", () => {
    const make = (text: string) => label([...text].map(c => code39[c]));
    expect(scanBars(make("*ABU-0123456789*"))).toBe("ABU-0123456789");
    expect(scanBars(make("*ABU-01234"))).toBeUndefined();
    expect(scanBars(make("*BAU-01234*"))).toBeUndefined();
    const blank = make("*ABU-1020*");
    blank.data.fill(240);
    expect(scanBars(blank)).toBeUndefined();
  });

  it("ignores tracking URLs, product codes and other native scan results", () => {
    for (const code of ["1020", "ABU-1020/", "https://example.test/ABU-1020", "ABU-12?x", "ABU-"]) {
      expect(printedId(code)).toBeUndefined();
    }
    expect(printedId(" abu-1020 ")).toBe("ABU-1020");
  });
});
