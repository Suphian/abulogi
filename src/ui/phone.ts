export type PhoneCode = "970" | "972" | "962";
/** What a phone field shows: the picked code, and the number after it without its leading 0.
 * A box that also takes an email has no code until a phone is typed. `typed` is then
 * everything that was really typed, in case it turns out to be an email after all. */
export type Phone = { code?: PhoneCode; text: string; typed?: string };
type Codes = readonly PhoneCode[];

const every: Codes = ["970", "972", "962"];
/** How mobile numbers start under each code. */
const starts: Record<PhoneCode, RegExp> = { "970": /^5[69]/, "972": /^5[0-689]/, "962": /^7[789]/ };

const latin = (text: string) => text.replace(/[٠-٩۰-۹]/g, digit => String(digit.charCodeAt(0) % 16));
const digitsOf = (text: string) => latin(text).replace(/\D/g, "");
const compact = (text: string) => latin(text).replace(/[\s().-]/g, "");

/** 59 900 0001, or 2 222 0000 for a landline. Anything else stays as it is. */
function group(digits: string) {
  const parts = digits.match(/^([2-489]|[57]\d)(\d{0,3})(\d*)$/);
  return parts ? parts.slice(1).filter(Boolean).join(" ") : digits;
}

/** Reads a number in any common form. A code in the text wins over the picked one. */
export function readPhone(input: string, picked: PhoneCode, codes: Codes) {
  const plus = /^\D*\+/.test(latin(input));
  const digits = digitsOf(input);
  const number = digits.replace(/^0+/, "");
  for (const code of codes) {
    if (!number.startsWith(code)) continue;
    const local = number.slice(code.length).replace(/^0/, "");
    // People leave out the plus as well. No number without a code looks like this.
    if (plus || starts[code].test(local) || number.length > 9) return { code, text: group(local) };
  }
  return { code: picked, text: plus ? "+" + number : group(number) };
}

/** 052 only exists under +972, so the code follows the number. */
export function phoneCode({ code, text }: Phone, codes: Codes) {
  const digits = digitsOf(text);
  return !code || starts[code].test(digits) ? code : codes.find(other => starts[other].test(digits)) ?? code;
}

/** What a form receives: 0599000001, or +972599000001 when the code is not the usual one. */
export function phoneValue(phone: Phone, codes: Codes) {
  const code = phoneCode(phone, codes);
  if (!code) return phone.text;
  const number = phone.text.replace(/ /g, "");
  if (!/^[2-9]/.test(number)) return number;
  return code === "970" ? "0" + number : "+" + code + number;
}

/** How every screen writes a number: +970 59 900 0001. An email, or anything else that is
 * not a whole phone number, stays as it is. */
export function phoneText(value: string) {
  if (!/^(?:\+|0)\d+$/.test(compact(value))) return value;
  const phone = readPhone(value, "970", every);
  if (!/^(?:[2-489]\d{7}|[57]\d{8})$/.test(phone.text.replace(/ /g, ""))) return value;
  return "+" + phoneCode(phone, every) + " " + phone.text;
}

/** Regroups after a key press or a paste, and keeps the caret beside the same digit. */
export function editPhone(before: Phone, input: string, caret: number, codes: Codes, inputType?: string, orEmail?: boolean) {
  const original = input, digits = digitsOf(input);
  let after = compact(input.slice(caret)).length;
  // The spaces are ours. Deleting one takes the digit on its other side.
  if (before.code && /^[\d ]+$/.test(input) && digits === digitsOf(before.text) && input.length < before.text.length) {
    const at = digits.length - after;
    if (inputType === "deleteContentBackward") input = digits.slice(0, Math.max(0, at - 1)) + digits.slice(at);
    if (inputType === "deleteContentForward") {
      input = digits.slice(0, at) + digits.slice(at + 1);
      after = Math.max(0, after - 1);
    }
  }
  const phone: Phone = orEmail ? readPhoneOrEmail(input, before, codes) : readPhone(input, before.code ?? codes[0], codes);
  const { text } = phone;
  if (text === original) return { ...phone, caret };
  for (caret = text.length; after > 0 && caret > 0; caret--) if (compact(text[caret - 1])) after--;
  return { ...phone, caret: text[caret - 1] === " " ? caret - 1 : caret };
}

/** For a box that takes either. It is a phone as soon as it starts like one. */
export function readPhoneOrEmail(input: string, before: Phone, codes: Codes): Phone {
  const { code, text, typed = "" } = before;
  const added = !!code && input.startsWith(text);
  const all = added ? typed + input.slice(text.length) : input;
  const isPhone = code ? /^\+?\d+$/ : /^(?:0[2-9]\d+|(?:\+|00)97[02]\d*|(?:97[02])?0?5\d{8})$/;
  if (!isPhone.test(compact(all))) return { text: all };
  const phone = readPhone(input, code ?? codes[0], codes);
  return { ...phone, typed: added || !code ? all : "0" + digitsOf(phone.text) };
}
