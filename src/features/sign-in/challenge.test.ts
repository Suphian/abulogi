import { describe, expect, it } from "vitest";
import { countdown, issue, timing, verify, type Challenge } from "./challenge";

const start = 1_800_000_000_000;
const original = Object.freeze(issue(null, "000072", start));

function failedAttempts(count: number, time: number) {
  let current: Challenge | null = original;
  for (let i = 0; i < count; i++) {
    current = verify(current, "111111", time).challenge;
  }
  return current;
}

describe("pretend codes", () => {
  it("preserves leading zeroes and consumes the code on success", () => {
    expect(verify(original, "72", start).status).toBe("incorrect");
    const result = verify(original, "000072", start);
    expect(result).toEqual({ status: "valid", challenge: null });
    expect(verify(result.challenge, "000072", start).status).toBe("expired");
  });

  it("expires exactly five minutes after issue", () => {
    expect(verify(original, original.code, start + 299_999).status).toBe("valid");
    expect(verify(original, original.code, start + 300_000).status).toBe("expired");
    expect(verify(original, "111111", start + 300_000).status).toBe("expired");
  });

  it("allows a replacement after 30 seconds and invalidates the old code", () => {
    expect(issue(original, "333333", start + 29_999)).toBe(original);
    const replacement = issue(original, "333333", start + 30_000);
    expect(verify(replacement, original.code, start + 30_000).status).toBe("incorrect");
    expect(verify(replacement, "333333", start + 329_999).status).toBe("valid");
  });

  it("allows four mistakes, including across resends, and locks on the fifth", () => {
    const next = issue(failedAttempts(4, start), "444444", start + 30_000);
    expect(verify(next, next.code, start + 31_000).status).toBe("valid");
    const result = verify(next, "555555", start + 31_000);
    expect(result.status).toBe("locked");
    expect(verify(result.challenge, next.code, start + 32_000).status).toBe("locked");
    expect(next.failures).toBe(4);
  });

  it("locks for five minutes from the last mistake even across expiry", () => {
    const lastTry = start + 299_999;
    const locked = failedAttempts(5, lastTry);
    expect(timing(locked, lastTry + 1).lockedFor).toBe(300);
    expect(issue(locked, "888888", lastTry + 299_999)).toBe(locked);
    expect(verify(locked, "111111", lastTry + 299_999).challenge).toBe(locked);
    const fresh = issue(locked, "888888", lastTry + 300_000);
    expect(fresh.failures).toBe(0);
    expect(verify(fresh, "888888", lastTry + 300_000).status).toBe("valid");
  });

  it("shows the whole remaining second and never a negative countdown", () => {
    expect(timing(original, start + 29_999).resendIn).toBe(1);
    expect(timing(original, start + 30_000).resendIn).toBe(0);
    expect(timing(original, start + 400_000).expiresIn).toBe(0);
    expect(countdown(300)).toBe("5:00");
    expect(countdown(61)).toBe("1:01");
  });
});
