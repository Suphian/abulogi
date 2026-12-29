import { create } from "qrcode";
import { describe, expect, it } from "vitest";
import { detectedQr, parcelId, readQr } from "./qr";

function photo(value: string, rotated = false) {
  const { size, data: modules } = create(value).modules;
  const width = (size + 8) * 5;
  const data = new Uint8ClampedArray(width * width * 4).fill(255);
  for (let y = 0; y < width; y++) for (let x = 0; x < width; x++) {
    const row = Math.floor(y / 5) - 4;
    const col = Math.floor(x / 5) - 4;
    if (row < 0 || col < 0 || row >= size || col >= size || !modules[row * size + col]) continue;
    const pixel = 4 * (rotated ? x * width + width - 1 - y : y * width + x);
    data.fill(15, pixel, pixel + 3);
  }
  return { data, width, height: width };
}

describe("pickup QR reader", () => {
  it("decodes a real parcel QR locally in either orientation", async () => {
    expect(await readQr(photo("ABU-1020"))).toBe("ABU-1020");
    expect(await readQr(photo("ABU-0123456789", true))).toBe("ABU-0123456789");
  });

  it("does not guess when two QR codes share a camera frame or photo", async () => {
    const first = photo("ABU-1020");
    const second = photo("ABU-1021");
    const data = new Uint8ClampedArray(first.data.length * 2);
    data.set(first.data);
    data.set(second.data, first.data.length);
    expect(await readQr({ data, width: first.width, height: first.height * 2 })).toBeUndefined();
    const qr = { format: "qr_code", rawValue: "ABU-1020" };
    expect(detectedQr([qr])).toBe("ABU-1020");
    expect(detectedQr([qr, { ...qr, rawValue: "ABU-1021" }])).toBeUndefined();
    expect(detectedQr([{ ...qr, format: "code_39" }])).toBeUndefined();
    expect(detectedQr([])).toBeUndefined();
  });

  it("rejects unrelated QR codes, truncated IDs and an empty image", async () => {
    for (const code of ["1020", "ABU-1020/", "https://example.test/ABU-1020", "ABU-12?x", "ABU-", "ABU-12\nABU-13"]) {
      expect(parcelId(code)).toBeUndefined();
    }
    expect(parcelId(" abu-1020 ")).toBe("ABU-1020");
    expect(await readQr(photo("https://example.test/ABU-1020"))).toBeUndefined();
    const blank = photo("ABU-1020");
    blank.data.fill(255);
    expect(await readQr(blank)).toBeUndefined();
  });
});
