import { codesKey, storedItem } from "@/data/storage";
import { issue, timing, verify, type Challenge } from "@/domain/challenge";

// Keep attempts across reloads and tab changes. This is a simulation: codes
// are visible in this browser. Passwords are never part of this record.
type Codes = Record<string, Challenge>;

function valid(value: unknown): value is Codes {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    && Object.values(value).every(item =>
      item && typeof item.code === "string" && /^\d{6}$/.test(item.code)
      && Number.isFinite(item.issuedAt) && Number.isInteger(item.failures)
      && Number.isFinite(item.lockedUntil),
    );
}

const codes = storedItem(() => window.localStorage, codesKey, valid);

function save(entries: Codes, identity: string, next: Challenge | null, now: number) {
  const live = Object.fromEntries(Object.entries(entries).filter(([, item]) => {
    const { expiresIn, lockedFor } = timing(item, now);
    return expiresIn || lockedFor;
  }));
  if (next) live[identity] = next;
  else delete live[identity];
  codes.write(Object.keys(live).length ? live : null);
  return !codes.memoryOnly;
}

export function watchCode(identity: string, update: (next: Challenge | null) => void) {
  function refresh(event: StorageEvent) {
    if (event.key === codesKey || event.key === null) {
      update(codes.read()?.[identity] ?? null);
    }
  }
  window.addEventListener("storage", refresh);
  return () => window.removeEventListener("storage", refresh);
}

export function requestCode(identity: string) {
  const entries = codes.read() ?? {};
  const now = Date.now();
  const random = crypto.getRandomValues(new Uint32Array(1))[0];
  const code = String(random % 1_000_000).padStart(6, "0");
  const challenge = issue(entries[identity] ?? null, code, now);
  return { challenge, now, stored: save(entries, identity, challenge, now) };
}

export function checkCode(identity: string, input: string) {
  const entries = codes.read() ?? {};
  const now = Date.now();
  const result = verify(entries[identity] ?? null, input, now);
  return { ...result, now, stored: save(entries, identity, result.challenge, now) };
}
