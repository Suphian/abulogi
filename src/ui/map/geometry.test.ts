import { describe, expect, it } from "vitest";
import {
  bounds, distance, headingAt, lineLength, pointAndHeadingAt, pointAt, splitLine,
} from "./geometry";

const a = { lat: 0, lng: 0 };
const b = { lat: 0, lng: 1 };
const c = { lat: 1, lng: 1 };

describe("route geometry", () => {
  it("handles an empty line without inventing a location", () => {
    expect(lineLength([])).toBe(0);
    expect(pointAt([], 0)).toBeNull();
    expect(headingAt([], 1)).toBe(0);
    expect(splitLine([], a)).toEqual({ done: [], ahead: [] });
    expect(bounds([])).toBeNull();
  });

  it("centres on a single point or a stationary run", () => {
    for (const line of [[b], [b, b, b]]) {
      expect(lineLength(line)).toBe(0);
      expect(pointAndHeadingAt(line, 0.5)).toEqual({ point: b, heading: 0 });
      expect(splitLine(line, c)).toEqual({ done: [b], ahead: line });
      expect(bounds(line)).toEqual({ west: 1, east: 1, south: 0, north: 0 });
    }
  });

  it("measures metres and accounts for latitude", () => {
    expect(distance(a, b)).toBeCloseTo(111195, 0);
    expect(distance({ lat: 60, lng: 1 }, { lat: 60, lng: 0 })).toBeCloseTo(55597, 0);
    expect(lineLength([a, a, b, b, c])).toBeCloseTo(222390, 0);
    expect(bounds([b, c, a])).toEqual({ south: 0, north: 1, west: 0, east: 1 });
  });

  it("uses distance shares, clamps at both ends and skips zero-length segments", () => {
    const line = [a, a, b, b, { lat: 3, lng: 1 }, { lat: 3, lng: 1 }];
    expect(pointAndHeadingAt(line, -1)).toEqual({ point: a, heading: 90 });
    expect(pointAt(line, 0.5)?.lat).toBeCloseTo(1);
    expect(pointAt(line, 0.5)?.lng).toBe(1);
    expect(pointAndHeadingAt(line, 2)).toEqual({ point: line[4], heading: 0 });
    expect(pointAndHeadingAt([a, b, b, c], 0.5)).toEqual({ point: b, heading: 0 });
    expect(headingAt([c, b, b], 1)).toBe(180);
    expect(headingAt([b, a], 0)).toBe(270);
  });

  it("splits at the perpendicular projection between vertices and keeps the input intact", () => {
    const line = Object.freeze([a, b, b, c]);
    const cut = { lat: 0.8, lng: 1 };
    expect(splitLine(line, { lat: 0.8, lng: 1.1 })).toEqual({
      done: [a, b, b, cut], ahead: [cut, c],
    });
    expect(splitLine([a, b, c], b)).toEqual({ done: [a, b], ahead: [b, c] });
    expect(splitLine([a, b], { lat: 0, lng: -1 })).toEqual({ done: [a], ahead: [a, b] });
    expect(splitLine([a, b], c)).toEqual({ done: [a, b], ahead: [b] });
  });
});
