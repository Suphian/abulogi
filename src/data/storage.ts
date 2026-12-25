export type StorageSource = () => Pick<Storage, "getItem" | "setItem" | "removeItem">;

export const stateKey = "abulogi.state";
export const sessionKey = "abulogi.session";
export const codesKey = "abulogi.sign-in";

// Either accessing storage (privacy settings) or writing it (quota) can fail.
// Keep the last value for this tab so the next read never rolls back a change.
export function storedItem<T>(source: StorageSource, key: string, valid: (value: unknown) => value is T) {
  let memoryOnly = false;
  let raw: string | null = null;
  let value: T | null = null;

  function read() {
    if (memoryOnly) return value;
    let next: string | null;
    try {
      next = source().getItem(key);
    } catch {
      memoryOnly = true;
      return value;
    }
    if (next === raw) return value;
    raw = next;
    try {
      const parsed: unknown = next && JSON.parse(next);
      value = valid(parsed) ? parsed : null;
    } catch {
      value = null;
    }
    return value;
  }

  function write(next: T | null) {
    value = next;
    if (memoryOnly) return;
    raw = next === null ? null : JSON.stringify(next);
    try {
      if (raw === null) source().removeItem(key);
      else source().setItem(key, raw);
    } catch {
      memoryOnly = true;
    }
  }

  return { read, write, get memoryOnly() { return memoryOnly; } };
}
