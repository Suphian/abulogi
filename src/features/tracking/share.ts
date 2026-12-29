import type { Contact } from "@/components/links";
import type { Lang, Text2 } from "@/domain";
import { fullNumber, whatsappFor } from "@/domain/phone";
import { showTrackingNumber } from "@/domain/trackingNumber";
import { translate } from "@/i18n";
import { words } from "./strings";

/** The full address of a page. Outside a browser there is no site yet, so only the path. */
export function pageAddress(path: string) {
  return typeof window === "undefined" ? path : new URL(path, window.location.origin).href;
}

export const trackPath = (number: string) => "/track/" + number;

type Tracking = { shopName: Text2; number: string };

/** What a shop sends itself. It opens the public page, where the recipient proves who they are. */
export function trackingText({ shopName, number }: Tracking, lang: Lang) {
  const subject = translate(words.subject, lang, { shop: shopName[lang] });
  const shown = showTrackingNumber(number);
  // Arabic needs the marks to keep the groups in order. The address stays on its own line without
  // any, because an app could take a mark as part of the link.
  const digits = lang === "ar" ? `\u2066${shown}\u2069` : shown;
  return { subject, body: `${subject}: ${digits}\n${pageAddress(trackPath(number))}` };
}

/** Opens the sender's own app with the message written. A missing contact lets them pick one there. */
export function sendLinks({ phone, whatsapp, email = "" }: Contact, { subject, body }: ReturnType<typeof trackingText>) {
  // WhatsApp wants the number without its plus.
  const chat = whatsappFor({ phone, whatsapp })?.slice(1) ?? "";
  const mobile = fullNumber(phone || whatsapp || "") ?? "";
  const address = email.split("@").map(encodeURIComponent).join("@");
  const text = encodeURIComponent(body);
  const mail = encodeURIComponent(body.replace("\n", "\r\n"));
  return {
    whatsapp: `https://wa.me/${chat}?text=${text}`,
    // Both iPhone and Android read this spelling.
    sms: `sms:${mobile}?&body=${text}`,
    email: `mailto:${address}?subject=${encodeURIComponent(subject)}&body=${mail}`,
  };
}
