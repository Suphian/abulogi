import { readFileSync } from "node:fs";
import { createRTL } from "@mapbox/mapbox-gl-rtl-text/rtl.js";
import { createExpression, validateStyleMin } from "@maplibre/maplibre-gl-style-spec";
import { expect, it } from "vitest";
import { baseStyle, placeName } from "./style";

it.each(["ar", "en"] as const)("validates the %s style and limits names to the two translations", lang => {
  const css = readFileSync("src/ui/theme.css", "utf8");
  const colors = new Map([...css.matchAll(/(--color-[\w-]+):\s*([^;]+)/g)].map(m => [m[1], m[2]]));
  const style = baseStyle(lang, { getPropertyValue: key => colors.get(key) ?? "" });
  expect(validateStyleMin(style)).toEqual([]);
  const name = placeName(lang);
  for (const layer of style.layers) {
    if (layer.type === "symbol") expect(layer.layout?.["text-field"]).toEqual(name);
  }
  const expression = createExpression(name, "text-field");
  if (expression.result === "error") throw expression.value[0];
  const evaluate = (properties: Record<string, string>) =>
    expression.value.evaluate({ zoom: 12 }, { type: "Point", properties });
  expect(evaluate({ "name:ar": "الخليل", "name:en": "Hebron", name: "local" }))
    .toBe(lang === "ar" ? "الخليل" : "Hebron");
  expect(evaluate({ "name:ar": "الخليل" })).toBe("الخليل");
  expect(evaluate({ "name:en": "Hebron", "name:ar": "" })).toBe("Hebron");
  expect(evaluate({ name: "local" })).toBe("");
});

it("shapes and reorders the label with the locally served RTL module", async () => {
  const wasm = readFileSync("public/map/mapbox-gl-rtl-text.wasm");
  const rtl = await createRTL(new Response(wasm, { headers: { "Content-Type": "application/wasm" } }));
  const joined = rtl.applyArabicShaping("الخليل");
  expect(joined).toMatch(/^[\uFE70-\uFEFF]+$/u);
  expect(rtl.processBidirectionalText(joined, [])).toEqual([[...joined].reverse().join("")]);
});
