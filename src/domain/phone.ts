/** Mobile numbers that exist under each code, in local form. Palestinian numbers (056 and
 * 059) work under both +970 and +972. The others only work under their own code.
 * Israel: data.gov.il/dataset/israel-numbering-plan. Jordan: its numbering notices to the ITU. */
const mobiles = {
  "970": /^05[69]\d{7}$/,
  "972": /^05[0-689]\d{7}$/,
  "962": /^07[789]\d{7}$/,
};

// Spaces, brackets, dots and dashes, plus the invisible marks copied along from a chat.
const separators = /[\s().\-\u2010-\u2015\u2212\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g;

const compact = (value: string) =>
  value.replace(/[٠-٩۰-۹]/g, digit => String(digit.charCodeAt(0) % 16)).replace(separators, "");

function parse(value: string) {
  const [, typed, rest] = compact(value).match(/^(?:(?:\+|00)?(970|972|962))?0?([57]\d{8})$/) ?? [];
  if (!rest) return null;
  const local = "0" + rest;
  const code = (typed ?? (mobiles["970"].test(local) ? "970" : "972")) as keyof typeof mobiles;
  return mobiles[code].test(local) ? { code, local } : null;
}

/** The form people are matched by. "+970 59 900 0001" and "+972 59 900 0001" are both 0599000001. */
export function mobile(value: string) {
  const number = parse(value);
  return number && number.code !== "962" ? number.local : null;
}

/** The number without its code. */
export function localNumber(value: string) {
  return parse(value)?.local ?? null;
}

/** Finds a number typed with or without spaces, a 0 or a code, even before it is complete. */
export function phoneMatches(query: string, ...phones: (string | undefined)[]) {
  // 970 alone could be part of any number. In front of a mobile number it is a code.
  const digits = compact(query).replace(/^(?:(?:\+|00)(?:97[02]|962)|(?:97[02]|962)(?=0?[57]))0?/, "0");
  return /^\d{2,}$/.test(digits) && phones.some(phone => localNumber(phone ?? "")?.includes(digits));
}

/** The number with its code, which is what WhatsApp needs. */
export function fullNumber(value: string) {
  const number = parse(value);
  return number && "+" + number.code + number.local.slice(1);
}

type Numbers = { phone?: string; whatsapp?: string };

/** The number to open in WhatsApp. It is the phone unless another one was given. */
export function whatsappFor({ phone, whatsapp }: Numbers) {
  return fullNumber(whatsapp?.trim() || phone || "");
}

/** What the phone and WhatsApp fields show for a saved person. The same number
 * under another code belongs in the phone field, where its code can be picked. */
export function contactFields({ phone = "", whatsapp = "" }: Numbers) {
  const same = phone && whatsapp && mobile(phone) === mobile(whatsapp);
  return same ? { phone: whatsapp, whatsapp: "" } : { phone, whatsapp };
}
