import { describe, expect, it } from "vitest";
import { appendStroke } from "./signature-path";

describe("appendStroke", () => {
  const previous = "M20 15L40 30";

  it("ignores taps, repeated events and tiny movements", () => {
    const point = { x: 45, y: 10 };
    expect(appendStroke("", [])).toBe("");
    expect(appendStroke("", [point])).toBe("");
    expect(appendStroke(previous, [point, point, { x: 46, y: 11 }])).toBe(previous);
  });

  it("rounds the coordinates and keeps captured pointers in the viewBox", () => {
    expect(appendStroke("", [
      { x: -10, y: -1 },
      { x: 26.6, y: 11.2 },
      { x: 415, y: 151 },
    ])).toBe("M0 0L27 11L320 140");
  });

  it("starts a separate line each time the pen lifts", () => {
    const path = appendStroke(previous, [{ x: 52, y: 22 }, { x: 70, y: 31 }]);
    expect(path).toBe(previous + "M52 22L70 31");
  });

  it("keeps both ends of long strokes and bounds the whole signature", () => {
    const points = Array.from({ length: 5000 }, (_, i) => ({
      x: 100 + i % 221, y: 100 + i % 41,
    }));
    points.push({ x: 320, y: 140 });
    const path = appendStroke(previous, points);
    expect(path.startsWith(previous + "M100 100")).toBe(true);
    expect(path.endsWith("L320 140")).toBe(true);
    expect(path.length).toBeLessThan(6000);
    expect(appendStroke(path, points)).toBe(path);
  });
});
