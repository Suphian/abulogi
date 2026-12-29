export type StorageSource = () => Pick<Storage, "getItem" | "setItem" | "removeItem">;

export const stateKey = "abulogi.state";
export const sessionKey = "abulogi.session";
export const codesKey = "abulogi.sign-in";
export const signUpKey = "abulogi.sign-up";
export const recipientCodeKey = "abulogi.recipient-code";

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

  function persist(next: T | null) {
    if (memoryOnly) return false;
    try {
      const json = next === null ? null : JSON.stringify(next);
      if (json === null) source().removeItem(key);
      else source().setItem(key, json);
      raw = json;
      value = next;
      return true;
    } catch {
      return false;
    }
  }

  function write(next: T | null) {
    if (!persist(next)) {
      value = next;
      memoryOnly = true;
    }
  }

  return { read, write, persist, get memoryOnly() { return memoryOnly; } };
}
