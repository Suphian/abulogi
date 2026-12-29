import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { dispatch, fixture, user } from "@/domain/fixtures";
import { LanguageProvider } from "@/i18n";
import { RouteScreen } from "../RouteScreen";

const { s: state, now } = fixture(true);
const actor = user(dispatch);
let params: URLSearchParams;
vi.mock("next/navigation", () => ({ useSearchParams: () => params }));
vi.mock("@/data", () => ({
  useActor: () => actor, useAppState: () => state, useNow: () => now,
  useCurrentUser: () => state.users.find(u => u.id === dispatch),
}));

function render(query: string) {
  params = new URLSearchParams(query);
  return renderToStaticMarkup(createElement(LanguageProvider, null, createElement(RouteScreen)));
}

it("renders seven selectable dates, a day off and no missing windows", () => {
  const result = render("view=week");
  expect(result.match(/<time dateTime=/gi)).toHaveLength(7);
  expect(result).toContain('aria-current="date"');
  expect(result).toContain("Day off");
  expect(result).toContain("Driver Karam");
  expect(result).toContain("No driver");
  expect(result).not.toContain('aria-label="No time set"');
  expect(result).not.toContain("ABU-1031");
  expect(result).not.toContain("ABU-1020");
  expect(result).not.toMatch(/[\u0621-\u064a]/);
});

it("shows a driver's day in Arabic with Western digits and no English demo names", () => {
  vi.stubGlobal("document", { documentElement: { lang: "ar", dataset: {} } });
  try {
    const page = render("view=week&day=2026-12-25&courier=u-driver-1");
    const words = page.replace(/<[^>]+>/g, " ").replace(/ABU-\d+/g, "");
    expect(words).toContain("السائق كرم");
    expect(words).toContain("11:00–14:00");
    expect(words).not.toMatch(/[a-z٠-٩]/i);
  } finally {
    vi.unstubAllGlobals();
  }
});

it("uses the URL to render the exact driver and time windows", () => {
  const result = render("view=week&day=2026-12-25&courier=u-driver-1");
  expect(result).toContain("11:00–14:00");
  expect(result).toContain("ABU-1020");
  expect(result).not.toContain("ABU-1021");
  expect(result).not.toContain("ABU-1031");
  expect(render("view=week&day=2026-12-25&courier=none")).toContain("ABU-1038");
  expect(render("view=week&day=2026-12-27")).toContain("No parcels for this day");
});
