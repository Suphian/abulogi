import { createElement as h } from "react";
import { renderToStaticMarkup as render } from "react-dom/server";
import { expect, it } from "vitest";
import { matchingCommands } from "./menus";
import {
  ChoiceLine, GroupedList, Line, Progress, StateIcon, Switch, VehicleArt, type LineGroup, type VehicleShape,
} from "./index";
import { Vehicle } from "./map/vehicle";

const vehicles: VehicleShape[] = ["foot", "bicycle", "motorbike", "car", "taxi", "van"];

it("matches translated search terms, marks, tatweel and spelling variants", () => {
  const groups = [{ key: "a", title: "One", items: [
    { key: "b", title: "أَحْـمَد", note: "علي", find: "Ahmad Ali", onChoose() {} },
    { key: "c", title: "Other", onChoose() {} },
  ] }];
  for (const query of ["aHmAd", "عَلى احمد", "إحمد علی", "ali أَحمد", "آحمد"]) {
    expect(matchingCommands(groups, query)[0].items.map(item => item.key)).toEqual(["b"]);
  }
  expect(matchingCommands(groups, "none")).toEqual([]);
  expect(matchingCommands(groups, "  ")[0].items).toHaveLength(2);
});

it("keeps a real row control separate from the checkbox and action", () => {
  const line = {
    title: "A", icon: h(StateIcon, { shape: "empty" }), onSelect() {},
    check: { checked: true, label: "Select", onChange() {} }, action: h("button", null, "Edit"),
  };
  expect(render(h(Line, line))).toMatch(/<input .*<\/label><button [^>]+><\/button>.*<button>Edit/);
  expect(render(h(Line, { ...line, href: "/test" }))).toMatch(/<a [^>]*href="\/test"[^>]*><\/a>/);
  const group: LineGroup = { key: "a", title: "A", count: 1, lines: [{ ...line, key: "one" }], startsClosed: true };
  const html = render(h(GroupedList, { label: "All", groups: [group] }));
  expect(html).toContain('aria-expanded="false"');
  expect(html).toContain('hidden=""');
  expect(html).toContain('aria-label="Select"');
});

it("names meaningful drawings and hides redundant icons", () => {
  expect(render(h(StateIcon, { shape: "dashed" }))).toContain('aria-hidden="true"');
  expect(render(h(StateIcon, { shape: "moving", label: "Now" }))).toContain('aria-label="Now"');
  const drawn = vehicles.map(kind => {
    expect(render(h(VehicleArt, { kind, label: kind }))).toContain(`aria-label="${kind}"`);
    return render(h(VehicleArt, { kind, label: "" }));
  });
  expect(new Set(drawn).size).toBe(vehicles.length);
  expect(new Set(vehicles.map(kind => render(h(Vehicle, { kind, angle: 0 })))).size).toBe(vehicles.length);
});

it("names a one-line choice with its value and a switch by its label", () => {
  const line = render(h(ChoiceLine, { label: "Vehicle", value: "Any" }));
  expect(line).toMatch(/^<button type="button" aria-haspopup="dialog"/);
  expect(line.replace(/<[^>]+>/g, " ").trim().split(/\s+/)).toEqual(["Vehicle", "Any"]);
  const on = render(h(Switch, { label: "Fragile", checked: true, onChange() {} }));
  expect(on).toMatch(/^<label .*role="switch".*<\/label>$/);
  expect(on).toContain('checked=""');
  expect(render(h(Switch, { label: "Fragile", checked: false, onChange() {} }))).not.toContain("checked=");
});

it("bounds the drawn and spoken progress together", () => {
  for (const [value, percent] of [[-1, 0], [NaN, 0], [.62, 62], [2, 100]]) {
    const html = render(h(Progress, { label: "Status", value, moving: true }));
    expect(html).toContain(`aria-valuenow="${percent}"`);
    expect(html).toContain(`width:${percent}%`);
  }
});
