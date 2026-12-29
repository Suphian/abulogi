import type { AppState, Parcel } from "./types";

/** cyrb53: 53 well-mixed bits from any text. */
export function digest(text: string) {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    a = Math.imul(a ^ code, 2654435761);
    b = Math.imul(b ^ code, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return 2 ** 32 * (b & 0x1fffff) + (a >>> 0);
}

/**
 * Twelve digits: nothing to mishear, the same in Arabic and English, and not in order like the
 * ABU number. It comes from the parcel's own random link token, so one number says nothing about
 * another, and twelve digits are far too few to work the token back out. The parcel then keeps it,
 * even when the token is replaced.
 */
export function newTrackingNumber(token: string, parcels: readonly Parcel[]) {
  for (let attempt = 0; ; attempt++) {
    const number = String(1e11 + digest(attempt ? `${token}#${attempt}` : token) % 9e11);
    if (!parcels.some(p => p.trackingNumber === number)) return number;
  }
}

/** Parcels saved before this get their number the first time the browser opens them. */
export function withTrackingNumbers(state: AppState): AppState {
  if (state.parcels.every(p => p.trackingNumber)) return state;
  const parcels = [...state.parcels];
  parcels.forEach((p, i) => {
    if (!p.trackingNumber) parcels[i] = { ...p, trackingNumber: newTrackingNumber(p.buyerToken, parcels) };
  });
  return { ...state, parcels };
}

export function onlyDigits(input: string) {
  // Both Arabic digit ranges start at a multiple of 16.
  return input.replace(/[٠-٩۰-۹]/g, digit => String(digit.charCodeAt(0) % 16)).replace(/\D/g, "");
}

/** What a person typed or pasted, with any spaces, dashes or Arabic digits. */
export function trackingNumberFrom(input: string) {
  const number = onlyDigits(input);
  return /^[1-9]\d{11}$/.test(number) ? number : null;
}

export function showTrackingNumber(number: string) {
  return number.replace(/\d{4}(?=\d)/g, "$& ");
}
