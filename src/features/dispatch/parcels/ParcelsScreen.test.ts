import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { dispatch, fixture, user } from "@/domain/fixtures";
import { LanguageProvider } from "@/i18n";
import { ParcelsScreen } from "../ParcelsScreen";

const { s: state, now } = fixture(true);
const actor = user(dispatch);
let params: URLSearchParams;
vi.mock("next/navigation", () => ({ useSearchParams: () => params, useRouter: () => ({}) }));
vi.mock("@/data", () => ({
  useActor: () => actor, useAppState: () => state, useNow: () => now,
  useCurrentUser: () => state.users.find(u => u.id === dispatch),
}));

function render(query: string) {
  params = new URLSearchParams(query);
  return renderToStaticMarkup(createElement(LanguageProvider, null, createElement(ParcelsScreen)));
}

it("restores one selected view, its filtered counts, search and one clear action", () => {
  const page = render("q=ABU-1020&area=hebron&sort=amount&view=open");
  expect(page).toContain('value="ABU-1020"');
  expect(page).toContain('value="amount" selected=""');
  expect(page).toContain('aria-pressed="true">All open 1');
  expect(page).toContain("Money to collect 1");
  expect(page).toContain("Delivered this week 0");
  expect(page).toContain("Area · Hebron");
  expect(page.match(/>Clear</g)).toHaveLength(1);
  expect(page.match(/class="ui-row-action"/g)).toHaveLength(1);
  expect(page).toContain("Buyer ");
  expect(page).toContain("Driver Karam");
  expect(page).not.toMatch(/[\u0621-\u064a]/);
});

it("matches a buyer by the name in either language, including on an older delivered parcel", () => {
  for (const q of ["Jamal", "جمال"]) {
    const page = render("q=" + encodeURIComponent(q));
    expect(page).toContain("ABU-1020");
    expect(page).toContain("ABU-1004");
  }
});
