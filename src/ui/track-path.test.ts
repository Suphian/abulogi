import { expect, it } from "vitest";
import { trackPath } from "./track-path";

const day = { x: 14, y: 23, next: false };
const step = { x: 30, y: 69, next: false };

it("leaves isolated dots unconnected", () => {
  expect(trackPath([])).toEqual({ solid: "", dashed: "", route: "" });
  expect(trackPath([day])).toEqual({ solid: "", dashed: "", route: "M14 23" });
});

it("shares both S-curves with the continuous motion path, leaving space for the dots", () => {
  const paths = trackPath([day, step, { ...day, y: 115 }]);
  expect(paths.solid).toBe("M14 29V30C14 46 30 46 30 62V63M30 75V76C30 92 14 92 14 108V109");
  expect(paths.route).toBe("M14 23V30C14 46 30 46 30 62V69V76C30 92 14 92 14 108V115");
  expect(paths.dashed).toBe("");
});

it("dashes only the strokes leading to future stops, including a future day", () => {
  const paths = trackPath([day, step, { ...step, y: 132.5, next: true }, { ...day, y: 200, next: true }]);
  expect(paths.solid).toBe(trackPath([day, step]).solid);
  expect(paths.dashed).toBe("M30 75V126.5M30 138.5V150.25C30 166.25 14 166.25 14 182.25V194");
  expect(paths.route).toContain("V69V132.5");
});

it("centres a compact bend across tall details and shortens it for close rows", () => {
  expect(trackPath([day, { ...step, y: 523 }]).route).toBe("M14 23V257C14 273 30 273 30 289V523");
  expect(trackPath([day, { ...step, y: 39 }]).route).toBe("M14 23V27C14 31 30 31 30 35V39");
});

it("keeps fractional positions and connects all forty steps", () => {
  const items = Array.from({ length: 40 }, (_, i) => ({ ...step, y: 69.25 + i * 47.5 }));
  const { solid, route } = trackPath([day, ...items]);
  expect(solid.match(/M/g)).toHaveLength(40);
  expect(route.match(/C/g)).toHaveLength(1);
  expect(route.endsWith("V1921.75")).toBe(true);
});
