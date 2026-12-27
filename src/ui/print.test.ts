import { create } from "qrcode";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { Barcode, LabelSheet, QrCode, SignatureView } from "./print";

it("prints a linear code with start/stop symbols and 12-module quiet zones", () => {
  const render = (value: string) => renderToStaticMarkup(createElement(Barcode, { value, label: "Scan" }));
  const html = render("ABU-1020");
  const bars = [...html.matchAll(/M(\d+) 2h(\d+)v26/g)];
  expect(bars).toHaveLength(50);
  expect(bars[0][1]).toBe("12");
  expect(html).toContain('viewBox="0 0 183 30"');
  expect(Number(bars.at(-1)![1]) + Number(bars.at(-1)![2])).toBe(171);
  expect(render("ABU-*")).toBe("");
});

it("draws every dark module in the correct position with a quiet zone", () => {
  const value = "EXAMPLE-01234";
  const html = renderToStaticMarkup(createElement(
    LabelSheet,
    null,
    createElement(QrCode, { value, label: "Scan" }),
  ));
  const { size, data } = create(value).modules;
  expect(html).toContain('aria-label="Scan"');
  expect(html).toContain(`viewBox="-4 -4 ${size + 8} ${size + 8}"`);
  const drawn = new Uint8Array(data.length);
  for (const [, x, y] of html.matchAll(/M(\d+) (\d+)h1v1h-1z/g)) {
    drawn[Number(y) * size + Number(x)] = 1;
  }
  expect(drawn).toEqual(data);
});

it("shows the saved signature in its original coordinate space", () => {
  const path = "M10 80L30 50L315 135";
  const html = renderToStaticMarkup(createElement(SignatureView, { path, label: "Mark" }));
  expect(html).toContain('aria-label="Mark"');
  expect(html).toContain('viewBox="0 0 320 140"');
  expect(html).toContain(`d="${path}"`);
});
