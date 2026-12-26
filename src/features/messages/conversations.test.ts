import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { dayOf } from "@/domain";
import { conversationsFor } from "@/domain/conversations";
import { dispatch, fixture, user } from "@/domain/fixtures";
import { conversationDays } from "./days";
import { MessageText } from "./MessageDetail";

it("shows each conversation once on its latest day and keeps open questions in the pending view", () => {
  const threads = conversationsFor(fixture(true).s, user(dispatch));
  const groups = conversationDays(threads, "all");
  expect(groups.flatMap(([, rows]) => rows)).toEqual(threads);
  for (const [day, rows] of groups) {
    expect(rows.every(row => dayOf(new Date(row.last.at)) === day)).toBe(true);
  }
  for (const kind of ["buyer", "shop", "driver"]) {
    const selected = conversationDays(threads, kind).flatMap(([, rows]) => rows);
    expect(selected.length).toBeGreaterThan(0);
    expect(selected).toEqual(threads.filter(t => t.kind === kind));
  }
  const pending = conversationDays(threads, "pending").flatMap(([, rows]) => rows);
  expect(pending.length).toBeGreaterThan(0);
  expect(pending).toEqual(threads.filter(t => t.entries.some(e => e.type === "question" && e.open)));
});

it.each(["en", "ar"] as const)("links only permitted parcel IDs inside a multi-stop notice in %s", language => {
  const original = fixture(true).s.messages.find(m => m.template === "driver_assigned")!;
  const message = { ...original, values: { ...original.values, parcelIds: "ABU-101, ABU-102", count: "2",
    windows: "2026-12-26 10:00-12:00, 2026-12-26 13:00-15:00" } };
  const links = new Map([["ABU-101", "/dispatch/parcels/ABU-101"]]);
  const html = renderToStaticMarkup(createElement(MessageText, { message, language, links }));
  expect(html).toContain('href="/dispatch/parcels/ABU-101"');
  expect(html).toContain("ABU-102");
  expect(html.match(/<a /g)).toHaveLength(1);
  expect(renderToStaticMarkup(createElement(MessageText, { message, language }))).not.toContain("<a ");
});
