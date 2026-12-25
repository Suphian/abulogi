import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { baseStyle } from "./map/style";

const theme = readFileSync("src/ui/theme.css", "utf8");
function palette(selector: string) {
  const start = theme.indexOf(selector);
  expect(start).toBeGreaterThanOrEqual(0);
  const block = theme.slice(start, theme.indexOf("}", start));
  return Object.fromEntries(Array.from(block.matchAll(/--color-([\w-]+):\s*(#[\da-f]{6});/gi),
    ([, key, value]) => [key, value]));
}

const light = palette("@theme static");
const dark = palette(':root[data-theme="dark"]');

function luminance(hex: string) {
  const channels = [1, 3, 5].map(i => {
    const n = parseInt(hex.slice(i, i + 2), 16) / 255;
    return n <= .04045 ? n / 12.92 : ((n + .055) / 1.055) ** 2.4;
  });
  return .2126 * channels[0] + .7152 * channels[1] + .0722 * channels[2];
}

function contrast(a: string, b: string) {
  const x = luminance(a), y = luminance(b);
  return (Math.max(x, y) + .05) / (Math.min(x, y) + .05);
}

it("uses the same resolved palette for automatic and explicit dark mode", () => {
  expect(theme).toContain("@media (prefers-color-scheme: dark)");
  expect(palette(':root:not([data-theme="light"])')).toEqual(dark);
  expect(Object.keys(light)).toEqual(Object.keys(dark));
  expect(theme).not.toContain("light-dark(");
});

for (const [mode, colors] of Object.entries({ light, dark })) {
  it(`keeps small text, controls, icons and the map legible in ${mode} mode`, () => {
    function check(fg: string, bg: string, minimum: number) {
      expect(contrast(colors[fg], colors[bg]), fg + " on " + bg).toBeGreaterThanOrEqual(minimum);
    }
    for (const bg of ["canvas", "surface", "raised", "selected"]) {
      for (const fg of ["ink", "secondary", "muted", "good", "warn", "bad"]) check(fg, bg, 4.5);
      for (const fg of ["focus", "control-line", "ring", "waiting", "moving", "done", "stopped"]) check(fg, bg, 3);
    }
    for (const bg of ["map", "road", "park", "water"]) {
      check("ink", bg, 4.5);
      check("focus", bg, 3);
      check("moving", bg, 3);
    }
    const style = baseStyle("ar", { getPropertyValue: key => colors[key.replace("--color-", "")] });
    for (const layer of style.layers) {
      if (layer.type === "background") expect(layer.paint?.["background-color"]).toBe(colors.map);
      if (layer.type === "line") expect(layer.paint?.["line-color"]).toBe(colors.road);
      if (layer.type === "symbol") expect(layer.paint?.["text-color"]).toBe(colors.ink);
    }
  });
}

it("keeps initials legible on every avatar hue", () => {
  const css = readFileSync("src/ui/details.css", "utf8");
  const hues = Array.from(css.matchAll(/background: (#[\da-f]{6});/gi), m => m[1]);
  expect(hues).toHaveLength(6);
  for (const hue of hues) expect(contrast(hue, "#ffffff"), hue).toBeGreaterThanOrEqual(4.5);
});
