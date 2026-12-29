import { afterEach, expect, it, vi } from "vitest";
import { sendLinks, trackingText } from "./share";

const tracking = { shopName: { en: "Khutwa Shoes", ar: "أحذية خطوة" }, number: "482739150648" };
const page = "https://abulogi.example/track/482739150648";

function text(lang: "en" | "ar") {
  vi.stubGlobal("window", { location: { origin: "https://abulogi.example" } });
  return trackingText(tracking, lang);
}
afterEach(() => { vi.unstubAllGlobals(); });

it("puts the public page right after the number, in either language", () => {
  expect(text("en")).toEqual({ subject: "Track your parcel from Khutwa Shoes",
    body: "Track your parcel from Khutwa Shoes: 4827 3915 0648\n" + page });
  // Without the marks, Arabic shows the last four digits first.
  expect(text("ar").body).toBe("تتبّع طردك من أحذية خطوة: \u20664827 3915 0648\u2069\n" + page);
});

it("never puts a hidden mark next to the address, where it could become part of the link", () => {
  for (const lang of ["en", "ar"] as const) expect(text(lang).body.split("\n")[1]).toBe(page);
});

it.each([
  [{ phone: "0599000099" }, "970599000099", "+970599000099", ""],
  [{ whatsapp: "+962790000120", phone: "0599000099" }, "962790000120", "+970599000099", ""],
  [{ whatsapp: "+970569000120" }, "970569000120", "+970569000120", ""],
  [{ email: "safa&co@example.test" }, "", "", "safa%26co@example.test"],
])("opens each app for %j with the message ready", (contacts, whatsapp, sms, email) => {
  const message = text("ar");
  const links = sendLinks(contacts, message);
  const address = new URL(links.whatsapp);
  expect(address.origin + address.pathname).toBe("https://wa.me/" + whatsapp);
  expect(address.searchParams.get("text")).toBe(message.body);
  expect(links.sms).toBe(`sms:${sms}?&body=${encodeURIComponent(message.body)}`);
  const mail = new URL(links.email);
  expect(mail.pathname).toBe(email);
  expect(mail.searchParams.get("subject")).toBe(message.subject);
  // Mail apps expect Windows line endings here.
  expect(mail.searchParams.get("body")).toBe(message.body.replace("\n", "\r\n"));
});
