import { readFileSync } from "node:fs";
import ts from "typescript";
import { expect, it } from "vitest";

// Screens show a number with PhoneNumber or the contact buttons, so it looks the same everywhere.
// pages.spec.ts checks what every page really prints.
// The driver's stop page is left out on purpose: a driver should not see the buyer's number at all.
const waiting = ["StopScreen.tsx"];
const raw = /(?<![=$])\{(?:[\w.?!]*\b(?:phone|whatsapp|supportPhone)|(?:contactText|fullNumber|localNumber|mobile)\([^()]*\))\}/g;

it("recognizes a number printed without its format", () => {
  for (const code of ["<Ltr>{buyer.phone}</Ltr>", "<b>{phone}</b>", "{shop?.whatsapp}", "<i>{contactText(p.buyer)}</i>"]) {
    expect(code.match(raw), code).toHaveLength(1);
  }
  for (const code of ["<PhoneNumber value={buyer.phone} />", "const { phone } = buyer;", "`tel:${phone}`", "{phone && <br />}"]) {
    expect(code.match(raw), code).toBeNull();
  }
});

it("never prints a phone number without its format", () => {
  const files = ts.sys.readDirectory("src", [".tsx"], [], ["features/**/*", "components/**/*", "app/**/*"]);
  expect(files.length).toBeGreaterThan(0);
  const found = files.filter(file => !waiting.some(name => file.endsWith("/" + name)))
    .flatMap(file => (readFileSync(file, "utf8").match(raw) ?? []).map(code => file + " " + code));
  expect(found).toEqual([]);
});
