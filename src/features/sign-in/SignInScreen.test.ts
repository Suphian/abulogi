import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { createSeedState, type User } from "@/domain";
import { availableDemos, demoBuyerToken } from "@/domain/seed";
import { scopeContacts } from "@/domain/contacts";
import { LanguageProvider } from "@/i18n";
import { ToastProvider } from "@/ui";
import { SignInScreen } from "./SignInScreen";

let seq = 0;
const seed = createSeedState({ now: () => new Date("2026-12-25T08:00:00Z"), newId: () => String(++seq) });
let users: User[];
vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));
vi.mock("@/data", () => ({
  useAppState: () => scopeContacts(seed, null),
  demoAccounts: () => availableDemos({ ...seed, users }),
  demoLink: () => demoBuyerToken(seed),
  useCurrentUser: () => null,
}));

function signInPage(accounts: User[]) {
  users = accounts;
  return renderToStaticMarkup(createElement(LanguageProvider, null,
    createElement(ToastProvider, null, createElement(SignInScreen))));
}

it("presents merchants and drivers, with staff separate from shared sign-in", () => {
  const page = signInPage(seed.users);
  const labels = page.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
  expect(labels).toMatch(/Merchant .*Driver .*Internal staff .*Email or phone number Password .*Get code Create account/);
  // People receiving a parcel use their private link or their tracking number. They have no account.
  expect(page).not.toMatch(/Customer|\/b\//);
  expect(page).toContain('href="/track"');
  expect(page).toContain('href="/sign-up"');
  expect(page).not.toMatch(/Nour|Hala|Karam|Sameer|Maha/);
  expect(page).not.toContain('role="tab"');
});

it("doesn't expose suspended or invited accounts", () => {
  const page = signInPage(seed.users.filter(user => user.status !== "active"));
  expect(page).not.toMatch(/Internal staff|Merchant|Driver/);
  expect(page).toContain("Email or phone number");
});
