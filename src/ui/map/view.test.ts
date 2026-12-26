import { expect, it } from "vitest";
import { routeHeading } from "./motion";
import { positions, settle, tags } from "./placement";
import { diagram, frameFor } from "./view";

const phone = { width: 360, height: 480 };
const inset = { start: 40, end: 10, bottom: 24, top: 12 };

it("accounts for the logical panel and controls without reversing east and west", () => {
  const en = frameFor(phone, { lang: "en", inset }, true, false);
  const ar = frameFor(phone, { lang: "ar", inset }, true, false);
  expect(en).toEqual({ x: 40, y: 12, width: 250, height: 400 });
  expect(ar).toEqual({ ...en, x: 70 });
  const offline = frameFor(phone, { lang: "ar", inset }, false, true);
  expect(offline).toEqual({ x: 10, y: 56, width: 310, height: 356 });
  const project = diagram(offline, { north: 31, south: 31, west: 34, east: 35 });
  expect(project({ lat: 31, lng: 34 }).x).toBeCloseTo(42);
  expect(project({ lat: 31, lng: 35 }).x).toBeCloseTo(288);
  const single = diagram(offline, { north: 31, south: 31, west: 35, east: 35 });
  expect(single({ lat: 31, lng: 35 })).toEqual({ x: 165, y: 234 });
});

it.each(["en", "ar"] as const)("keeps both %s tags clear of the vehicle, stops and controls at 360px", lang => {
  const frame = frameFor(phone, { lang }, true, false);
  const anchors = [[176, 94], [97, 404], [44, 280], [97, 218], [163, 218], [256, 63]]
    .map(([x, y]) => ({ x: x + frame.x, y }));
  const labels = tags(anchors, [false, true, false, false, false, true], frame);
  expect(labels.filter(Boolean)).toHaveLength(2);
  for (const label of labels) {
    if (!label) continue;
    expect(label.x).toBeGreaterThanOrEqual(frame.x);
    expect(label.x + label.width).toBeLessThanOrEqual(frame.x + frame.width);
    expect(label.y).toBeGreaterThanOrEqual(frame.y);
    expect(label.y + label.height).toBeLessThanOrEqual(frame.y + frame.height);
    for (const { x, y } of anchors) {
      expect(x + 22 <= label.x || x - 22 >= label.x + label.width
        || y + 22 <= label.y || y - 22 >= label.y + label.height).toBe(true);
    }
  }
});

it("separates coincident buttons and preserves the vehicle's actual location", () => {
  const frame = frameFor(phone, { lang: "en" }, false, false);
  const anchor = { x: 32, y: 32 };
  const pixels = positions([anchor, anchor, anchor, anchor], frame);
  expect(pixels[0]).toEqual(anchor);
  pixels.forEach((p, i) => {
    for (const q of pixels.slice(i + 1)) {
      expect(Math.max(Math.abs(p.x - q.x), Math.abs(p.y - q.y))).toBeGreaterThanOrEqual(44);
    }
  });
});

it("places compact endpoint names outside the route while leaving all pin targets clear", () => {
  const frame = { x: 0, y: 0, width: 330, height: 250 };
  const points = [{ x: 295, y: 54 }, { x: 40, y: 182 }];
  const [start, end] = tags(points, [true, true], frame, [22, 22]);
  expect(start && start.y + start.height).toBeLessThanOrEqual(points[0].y - 22);
  expect(end?.y).toBeGreaterThanOrEqual(points[1].y + 22);
});

it("faces the next segment at a turn and uses the arrival heading at the end", () => {
  const a = { lat: 31, lng: 35 }, b = { lat: 31, lng: 36 }, c = { lat: 32, lng: 36 };
  const vehicle = { key: "v", at: b, kind: "car", label: "Car" } as const;
  const route = { key: "v", done: [a, b], ahead: [b, c] };
  expect(routeHeading(vehicle, [route])).toBe(0);
  expect(routeHeading(vehicle, [{ ...route, ahead: [] }])).toBe(90);
  expect(routeHeading(vehicle, [{ ...route, key: "other", done: [c, b], ahead: [] }])).toBe(180);
});

it("keeps a place still while a vehicle drives past it", () => {
  const frame = { x: 0, y: 0, width: 400, height: 400 };
  const place = { x: 200, y: 200 };
  for (let x = 100; x <= 300; x += 5) {
    const [vehicle, still] = settle([{ x, y: 205 }, place], [false, true], frame);
    expect(still).toEqual(place);
    expect(Math.abs(vehicle.x - place.x) >= 44 || Math.abs(vehicle.y - place.y) >= 44).toBe(true);
  }
});

it("keeps a steady map's frame when the base map arrives or fails", () => {
  const size = { width: 390, height: 600 };
  for (const lang of ["en", "ar"] as const) {
    const waiting = frameFor(size, { lang, steady: "today" }, false, false);
    expect(frameFor(size, { lang, steady: "today" }, true, false)).toEqual(waiting);
    expect(frameFor(size, { lang, steady: "today" }, false, true)).toEqual(waiting);
  }
});
