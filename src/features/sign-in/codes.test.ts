import { afterEach, expect, it, vi } from "vitest";
import type { User } from "@/domain";
import { codesKey } from "@/data/storage";
import { identityFor, personFor } from "./identity";

const mobile = "0599000001";
const email = "staff@example.test";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  vi.resetModules();
});

it("normalizes alternate phone forms and email case before counting attempts", () => {
  expect(identityFor("phone", "+970 (599) 000 001")).toBe(mobile);
  expect(identityFor("phone", "+972599000001")).toBe(mobile);
  expect(identityFor("phone", "٠٥٩٩٠٠٠٠٠١")).toBe(mobile);
  expect(identityFor("phone", "059")).toBeNull();
  expect(identityFor("staff", " STAFF@Example.test ")).toBe(email);
  expect(identityFor("staff", "invalid")).toBeNull();
});

it("matches each method to the right role after verification, including invitations", () => {
  const invited: User = {
    id: "demo", name: { en: "Demo", ar: "تجربة" }, status: "invited",
    phone: mobile, email, roles: ["merchant"], sessions: [],
  };
  expect(personFor([invited], "phone", mobile)).toBe(invited);
  expect(personFor([invited], "staff", email)).toBeUndefined();
  const staff: User = { ...invited, roles: ["dispatcher"] };
  expect(personFor([staff], "phone", mobile)).toBeUndefined();
  expect(personFor([staff], "staff", email)).toBe(staff);
  expect(personFor([staff], "staff", "other@example.test")).toBeUndefined();
});

it("keeps a lock across reloads without locking out a different login", async () => {
  vi.useFakeTimers();
  const values = new Map<string, string>([[codesKey, "broken"]]);
  vi.stubGlobal("window", { localStorage: {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
  } });
  const { requestCode, checkCode } = await import("./codes");
  const { challenge } = requestCode(email);
  expect(challenge.code).toMatch(/^\d{6}$/);
  const wrong = challenge.code === "000000" ? "111111" : "000000";
  for (let i = 0; i < 5; i++) checkCode(email, wrong);
  vi.resetModules();
  const reloaded = await import("./codes");
  expect(reloaded.checkCode(email, challenge.code).status).toBe("locked");
  const other = reloaded.requestCode(mobile);
  expect(reloaded.checkCode(mobile, other.challenge.code).status).toBe("valid");
  expect(reloaded.checkCode(mobile, other.challenge.code).status).toBe("expired");
  vi.advanceTimersByTime(300_000);
  expect(reloaded.requestCode(email).challenge.failures).toBe(0);
});

it("keeps working in memory if storage is blocked", async () => {
  vi.stubGlobal("window", { get localStorage() { throw new Error("blocked"); } });
  const { requestCode, checkCode } = await import("./codes");
  const { challenge, stored } = requestCode(email);
  expect(stored).toBe(false);
  expect(checkCode(email, challenge.code).status).toBe("valid");
});
