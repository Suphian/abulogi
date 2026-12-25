import { createElement as h } from "react";
import { renderToStaticMarkup as render } from "react-dom/server";
import { expect, it } from "vitest";
import { Track } from "./track";

it("names the ordered list, marks the current step and opens only rows with details", () => {
  const html = render(h(Track, {
    label: "Updates",
    groups: [
      { key: 1, title: "Yesterday", items: [
        { key: 1, state: "done", title: "One", time: "10:00" },
      ] },
      { key: 2, title: "Today", items: [
        { key: 1, state: "current", title: "Two", time: "09:00", detail: "More", tone: "warn" },
        { key: 2, state: "next", title: "Three", time: "12:00", detail: "" },
      ] },
    ],
  }));
  expect(html).toContain('<ol role="list" aria-label="Updates">');
  expect(html.match(/<ol /g)).toHaveLength(3);
  expect(html.match(/aria-current="step"/g)).toHaveLength(1);
  expect(html.match(/<summary/g)).toHaveLength(1);
  expect(html).toMatch(/<li aria-current="step"><details><summary.*Two.*09:00.*<\/summary>.*More/);
  expect(html).toContain('data-tone="warn"');
  expect(html).toContain('<svg aria-hidden="true" class="ui-track-rail">');
});
