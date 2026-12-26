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

it("offers the owner and dispatcher before the other views and sign-in methods", () => {
  const page = signInPage(seed.users);
  const labels = page.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
  expect(labels).toMatch(/Look around as .*Nour Owner .*Hala Dispatcher .*Other views .*Shops and drivers Staff/);
  expect(page).toContain('aria-expanded="false"');
  expect(page).not.toMatch(/Karam|Sameer|Maha/);
});

it("keeps suspended and invited accounts out of the demo shortcuts", () => {
  const page = signInPage(seed.users.map(user => user.id === "u-dispatch" ? { ...user, status: "suspended" } : user));
  expect(page).toContain("Nour");
  expect(page).not.toContain("Hala");
  const noShortcuts = signInPage(seed.users.filter(user => user.status !== "active"));
  expect(noShortcuts).not.toMatch(/Look around as|Other views/);
  expect(noShortcuts).toContain("Phone number");
});
