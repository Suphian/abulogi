// Everything here takes a millisecond timestamp. A delayed UI tick must never
// extend the life of a code or shorten a lock.
export interface Challenge {
  code: string;
  issuedAt: number;
  failures: number;
  lockedUntil: number;
}

/** What a screen shows of one. The extras are for a visitor who did not type the address. */
export interface CodeView extends Challenge {
  /** Where it went, with most of it hidden. */
  to?: { channel: "whatsapp" | "sms" | "email"; address: string };
  /** No other code can be asked for. */
  last?: boolean;
}

const lifetime = 5 * 60_000;
const cooldown = 30_000;
const lockDuration = 5 * 60_000;

export function timing(current: Challenge | null, now: number) {
  const seconds = (until: number) => Math.max(0, Math.ceil((until - now) / 1000));
  if (!current) return { expiresIn: 0, resendIn: 0, lockedFor: 0 };
  const lockedFor = seconds(current.lockedUntil);
  return {
    lockedFor,
    expiresIn: seconds(current.issuedAt + lifetime),
    resendIn: Math.max(lockedFor, seconds(current.issuedAt + cooldown)),
  };
}

export function issue(current: Challenge | null, code: string, now: number): Challenge {
  const { resendIn, expiresIn } = timing(current, now);
  if (current && resendIn) return current;
  // Backing out or asking for another code doesn't buy five more guesses.
  const failures = current && expiresIn ? current.failures : 0;
  return { code, issuedAt: now, failures, lockedUntil: 0 };
}

export type Verification = {
  status: "valid" | "incorrect" | "locked" | "expired";
  challenge: Challenge | null;
};

export function verify(current: Challenge | null, input: string, now: number): Verification {
  const { lockedFor, expiresIn } = timing(current, now);
  if (lockedFor) return { status: "locked", challenge: current };
  if (!current || !expiresIn) return { status: "expired", challenge: null };
  if (current.code === input) return { status: "valid", challenge: null };
  const failures = current.failures + 1;
  const locked = failures >= 5;
  return {
    status: locked ? "locked" : "incorrect",
    challenge: { ...current, failures, lockedUntil: locked ? now + lockDuration : 0 },
  };
}

export function countdown(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}
