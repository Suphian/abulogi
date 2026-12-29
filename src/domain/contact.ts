import { fail } from "./context";
import { emailFor } from "./identity";
import { fullNumber, mobile } from "./phone";
import type { Buyer } from "./types";

/** WhatsApp is only stored when the phone alone would not lead to it: another number,
 * or the same one under another code. Blank means it is the same as the phone. */
function numbers(phone = "", whatsapp = "") {
  const local = phone.trim() ? mobile(phone) ?? fail("bad_phone", "phone") : undefined;
  const chat = whatsapp.trim() ? fullNumber(whatsapp) ?? fail("bad_phone", "whatsapp") : fullNumber(phone);
  return { phone: local, whatsapp: chat && chat !== fullNumber(local ?? "") ? chat : undefined };
}

/** Shops, drivers and staff always have a phone. */
export function accountNumbers(phone: string, whatsapp?: string) {
  const saved = numbers(phone, whatsapp);
  return { ...saved, phone: saved.phone ?? fail("bad_phone", "phone") };
}

/** Any one of the three is enough to reach a buyer. */
export function buyerContact(buyer: Pick<Buyer, "phone" | "whatsapp" | "email">) {
  const { phone, whatsapp } = numbers(buyer.phone, buyer.whatsapp);
  const email = buyer.email?.trim() ? emailFor(buyer.email) ?? fail("bad_email", "email") : undefined;
  if (!phone && !whatsapp && !email) fail("bad_phone", "phone");
  return { phone, whatsapp, email };
}
