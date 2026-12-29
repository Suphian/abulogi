import { createElement as h } from "react";
import { renderToStaticMarkup as render } from "react-dom/server";
import { expect, it } from "vitest";
import { Button } from "./button";
import { Field, Select, TextInput, WeightInput } from "./fields";
import { Grid, Stack } from "./layout";
import { DataTable } from "./list";
import { PhoneInput } from "./phone-input";
import { PhoneNumber } from "./phone-number";
import { BarList } from "./status";

it("associates a control with its label, existing description, hint and error", () => {
  const html = render(h(Field, {
    label: "Label", hint: "Hint", error: "Error",
    children: h(TextInput, { id: "example", "aria-describedby": "existing" }),
  }));
  expect(html).toContain('for="example"');
  expect(html).toContain('aria-describedby="existing example-hint example-error"');
  expect(html).toContain('aria-invalid="true"');
  expect(html).toContain('id="example-hint"');
  expect(html).toContain('id="example-error"');
});

it("groups consecutive options under one heading and leaves the rest plain", () => {
  const html = render(h(Select, { defaultValue: "b", options: [
    { value: "", label: "Choose", disabled: true },
    { value: "a", label: "A", group: "First" }, { value: "b", label: "B", group: "First" },
    { value: "c", label: "C", group: "Second", disabled: true },
  ] }));
  expect(html).toBe('<select class="ui-control"><option value="" disabled="">Choose</option>' +
    '<optgroup label="First"><option value="a">A</option><option value="b" selected="">B</option></optgroup>' +
    '<optgroup label="Second"><option value="c" disabled="">C</option></optgroup></select>');
});

it("reads the unit of a weight with its label, and opens a decimal keypad", () => {
  const html = render(h(Field, { label: "Weight", hint: "Hint", children: h(WeightInput, { id: "weight", unit: "kg" }) }));
  const unit = html.match(/<span class="[^"]*" id="([^"]+)">kg<\/span>/)?.[1];
  expect(unit).toBeTruthy();
  expect(html).toContain('aria-describedby="' + unit + ' weight-hint"');
  expect(html).toContain('inputMode="decimal"');
  expect(html).toContain('type="text"');
});

it("shows a phone grouped behind its flag and code, and names both parts", () => {
  const html = render(h(Field, {
    label: "Phone", error: "Error",
    children: h(PhoneInput, { id: "phone", name: "phone", required: true, defaultValue: "+972599000001" }),
  }));
  const input = html.match(/<input[^>]*>/)![0];
  for (const part of ['value="59 900 0001"', 'type="tel"', 'name="phone"', 'id="phone"', 'autoComplete="tel"',
    'required=""', 'aria-invalid="true"', 'aria-describedby="phone-error"', 'dir="ltr"']) expect(input).toContain(part);
  const [picker, ...countries] = html.match(/<button.*?<\/button>/g)!;
  // The button is named by its flag and code, and by the field it belongs to.
  const [, own] = picker.match(/aria-labelledby="(\S+) phone-label"/)!;
  expect(picker).toContain(`id="${own}"`);
  expect(html).toContain('id="phone-label"');
  for (const part of ["Country code", "رمز الدولة", "Israel", "إسرائيل", "+972", "<svg"]) expect(picker).toContain(part);
  expect(countries.map(row => [/Palestine.*فلسطين.*\+970/, /Israel.*إسرائيل.*\+972/].map(name => name.test(row))))
    .toEqual([[true, false], [false, true]]);
  expect(countries.map(row => row.match(/aria-checked="(\w+)"/)![1])).toEqual(["false", "true"]);
  for (const row of countries) expect(row).toContain("<svg");
});

it("shows no code in a box for an email or a phone until a phone is there", () => {
  const box = (defaultValue?: string) => render(h(PhoneInput, { orEmail: true, name: "identity", defaultValue }));
  expect(box()).not.toContain("<button");
  expect(box()).toContain('type="text"');
  expect(box("sameer@abulogi.example")).not.toContain("<button");
  expect(box("0599000001")).toContain("+970");
});

it("shows every number the same way, in one piece, and leaves an email alone", () => {
  const shown = (value: string) => render(h(PhoneNumber, { value }));
  expect(shown("0599000001")).toBe('<bdi class="ui-nowrap" dir="ltr">+970 59 900 0001</bdi>');
  expect(shown("+972520000001")).toContain(">+972 52 000 0001<");
  expect(shown("buyer@example.test")).toBe('<bdi dir="ltr">buyer@example.test</bdi>');
});

it("defaults to a non-submitting button and makes busy links inactive", () => {
  expect(render(h(Button, null, "Action"))).toContain('type="button"');
  const html = render(h(Button, { href: "/example", busy: true }, "Action"));
  expect(html).toContain('aria-disabled="true"');
  expect(html).toContain('aria-busy="true"');
  expect(html).not.toContain("href=");
});

it("uses spacing units for numeric gaps and limits grid tracks to the available width", () => {
  expect(render(h(Stack, { gap: 0 }))).toContain("gap:calc(var(--spacing) * 0)");
  expect(render(h(Stack, { gap: "1rem" }))).toContain("gap:1rem");
  const grid = render(h(Grid, { gap: 3, min: 320 }));
  expect(grid).toContain("gap:calc(var(--spacing) * 3)");
  expect(grid).toContain("min(100%, 320px)");
});

it("keeps column and row headers for the same table on phones and desktops", () => {
  const html = render(h(DataTable<string>, {
    columns: [
      { key: "value", header: "Value", cell: () => 10 },
      { key: "name", header: "Name", cell: item => item, primary: true },
    ],
    rows: ["Example"],
    rowKey: item => item,
    onRowClick: () => {},
  }));
  expect(html).toContain('scope="col"');
  expect(html).toContain('scope="row"');
  const name = html.match(/aria-labelledby="([^"]+)"/)?.[1];
  expect(name).toBeTruthy();
  expect(html).toContain(`id="${name}">Example`);
  expect(html).toContain('aria-hidden="true">Value');
});

it("renders labeled bars relative to the largest magnitude and handles all-zero data", () => {
  function bars(...values: number[]) {
    return render(h(BarList, {
      items: values.map(value => ({ label: "Value", value, display: String(value) })),
    }));
  }
  const html = bars(2, 8);
  expect(html).toContain("width:25%");
  expect(html).toContain("width:100%");
  expect(bars(0, 0)).not.toMatch(/NaN|Infinity/);
});
