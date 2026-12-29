import { createHmac, timingSafeEqual } from "node:crypto";

const prompts = {
  ask: ["أدخل رمز الاتصال ثم اضغط على زر المربع.", "Enter the call code, then press pound."],
  retry: ["الرمز غير صحيح. حاول مرة أخرى ثم اضغط على زر المربع.", "Try again, then press pound."],
  support: ["تعذّر توصيل المكالمة. للتحدث مع دعم أبو لوجي اضغط صفر.", "Press zero for AbuLogi support."],
  screen: ["مكالمة من أبو لوجي بخصوص طرد. للرد اضغط واحد.", "AbuLogi parcel call. Press one to accept."],
};

function prompt(kind, action) {
  const [ar, en] = prompts[kind];
  const keys = kind === "ask" || kind === "retry" ? 'finishOnKey="#"' : 'numDigits="1"';
  return `<Gather input="dtmf" ${keys} action="${action}" method="POST" actionOnEmptyResult="true" timeout="7">` +
    `<Say language="ar-XA" voice="Google.ar-XA-Standard-A">${ar}</Say>` +
    `<Say language="en-US" voice="woman">${en}</Say></Gather><Hangup/>`;
}

// Twilio's default form-POST signature covers the exact external URL followed
// by sorted name/value pairs. Do not derive this URL from proxy headers.
function verifiedForm(url, token, body, signature) {
  if (typeof body !== "string" || typeof signature !== "string") return null;
  const fields = new URLSearchParams(body);
  const keys = [...fields.keys()].sort();
  if (new Set(keys).size !== keys.length) return null;
  const signed = url + keys.map(k => k + fields.get(k)).join("");
  const expected = createHmac("sha1", token).update(signed).digest("base64");
  const actual = Buffer.from(signature);
  if (actual.length !== expected.length || !timingSafeEqual(actual, Buffer.from(expected))) return null;
  return Object.fromEntries(fields);
}

export function twilio(env = process.env) {
  const { TWILIO_AUTH_TOKEN: token, TWILIO_ACCOUNT_SID: account, RELAY_NUMBER: line,
    RELAY_SUPPORT: support, RELAY_ORIGIN: origin, RELAY_PREFIX: prefix } = env;
  const number = /^\+97[02]\d{8,9}$/;
  if (!token || !account || !/^https:\/\/[a-z0-9.-]+$/i.test(origin) ||
    !number.test(line) || !number.test(support) || support === line || !["+970", "+972"].includes(prefix)) {
    throw new Error("Configure a dedicated account, HTTPS origin, owned line, support and tested prefix");
  }

  function decode({ path, body, signature }) {
    if (!/^\/(voice|code|finish|support|(screen|accept|ended)\/CA[a-zA-Z0-9]+)$/.test(path)) return null;
    const event = verifiedForm(origin + path, token, body, signature);
    if (!event || event.AccountSid !== account || !/^CA[a-zA-Z0-9]+$/.test(event.CallSid)) return null;
    if (!path.includes("/", 1) && event.To !== line) return null;
    return { path, sid: event.CallSid, caller: event.From, dialed: event.To, digits: event.Digits };
  }

  function render(decision, { sid, path }) {
    const response = body => "<Response>" + body + "</Response>";
    switch (decision.kind) {
      case "ask":
      case "retry": return response(prompt(decision.kind, "/code"));
      case "support": return response(prompt("support", "/support"));
      case "screen": return response(prompt("screen", path.replace("/screen/", "/accept/")));
      case "accept": return "<Response/>";
      case "connect": {
        // Never omit callerId. Twilio's Dial default would pass through the caller.
        if (decision.callerId !== line || !/^05[0-689]\d{7}$/.test(decision.to)) return response("<Hangup/>");
        // Only 056 and 059 work under both codes.
        const destination = (/^05[69]/.test(decision.to) ? prefix : "+972") + decision.to.slice(1);
        if (destination === line) return response("<Hangup/>");
        return response(`<Dial action="/finish" method="POST" callerId="${line}" timeout="25" timeLimit="900">` +
          `<Number url="/screen/${sid}" statusCallback="/ended/${sid}" statusCallbackEvent="completed">` +
          `${destination}</Number></Dial>`);
      }
      case "help":
        return response(`<Dial callerId="${line}" timeLimit="900"><Number>${support}</Number></Dial>`);
      default: return response("<Hangup/>");
    }
  }
  return { line, decode, render };
}
