import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { createSeedState, type User } from "@/domain";
import { LanguageProvider } from "@/i18n";
import { ToastProvider } from "@/ui";
import { SignInScreen } from "./SignInScreen";

let seq = 0;
const seed = createSeedState({ now: () => new Date("2026-12-25T08:00:00Z"), newId: () => String(++seq) });
let users: User[];
vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));
vi.mock("@/data", () => ({
  useAppState: () => ({ ...seed, users }),
  useCurrentUser: () => null,
}));

function signInPage(accounts: User[]) {
  users = accounts;
  return renderToStaticMarkup(createElement(LanguageProvider, null,
    createElement(ToastProvider, null, createElement(SignInScreen))));
}

it("presents three experiences, with staff separate from shared sign-in", () => {
  const page = signInPage(seed.users);
  const labels = page.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
  expect(labels).toMatch(/Merchant .*Driver .*Customer .*Internal staff .*Email or phone number Password/);
  expect(page).toContain('/b/');
  expect(page).not.toMatch(/Nour|Hala|Karam|Sameer|Maha/);
  expect(page).not.toContain('role="tab"');
});

it("keeps tracking available without exposing suspended or invited accounts", () => {
  const page = signInPage(seed.users.filter(user => user.status !== "active"));
  expect(page).not.toMatch(/Internal staff|Merchant|Driver/);
  expect(page).toContain("Customer");
  expect(page).toContain("Email or phone number");
});
