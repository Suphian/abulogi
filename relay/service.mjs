import { createServer } from "node:http";
import { createJiti } from "jiti";

// Use the project's installed TS loader. Only this process imports the private router.
const load = createJiti(import.meta.url, { fsCache: false });
const { incomingCall, disputeRecord } = await load.import("../src/domain/incoming.ts");
const { mobile } = await load.import("../src/domain/rules.ts");

// Synchronous shared storage for this local relay. Keep only recent misses,
// never the entered digits. Both limits apply even to calls already in Gather.
const windowMs = 15 * 60 * 1000;
function blocked(attempts, line, caller, now, missed = false) {
  const number = mobile(caller ?? "");
  if (!number) return true;
  const lineKey = JSON.stringify([line]);
  const callerKey = JSON.stringify([line, number]);
  for (const [key, times] of attempts) {
    if (times.at(-1) <= now - windowMs) attempts.delete(key);
  }
  const recent = key => (attempts.get(key) ?? []).filter(t => t > now - windowMs);
  const byCaller = recent(callerKey);
  const byLine = recent(lineKey);
  if (missed) {
    attempts.set(callerKey, [...byCaller, now]);
    attempts.set(lineKey, [...byLine, now]);
  }
  return attempts.get(callerKey)?.length >= 3 || attempts.get(lineKey)?.length >= 30;
}

// Synchronous callbacks keep a single local line atomic. A hosted service needs
// shared session storage and a fresh authorized state lookup on every decision.
export function createRelay({ provider, readState, save, attempts, now = Date.now }) {
  if (!attempts) throw new Error("Supply shared attempt storage");
  const calls = new Map();
  const ttl = 20 * 60 * 1000;
  const end = { kind: "end" };

  function forget(id) {
    clearTimeout(calls.get(id)?.timer);
    calls.delete(id);
  }

  function offer(call) {
    call.step = "support";
    delete call.link;
    delete call.code;
    delete call.caller;
    return { kind: "support" };
  }

  function advance({ path, sid, caller, dialed, digits }) {
    const [, step, parent] = path.split("/");
    const id = parent || sid;
    const t = now();
    const call = calls.get(id);
    if (call && t - call.created >= ttl) {
      forget(id);
      return end;
    }
    if (step === "voice") {
      if (call || dialed !== provider.line) return end;
      const session = { caller, created: t, step: "code",
        timer: setTimeout(() => forget(id), ttl).unref() };
      calls.set(id, session);
      if (blocked(attempts, provider.line, caller, t)) return offer(session);
      const result = incomingCall(readState(), { caller, dialed }, provider.line);
      return result.kind === "ask" ? result : offer(session);
    }
    if (!call) return end;
    if (step === "code" && call.step === "code") {
      if (caller !== call.caller || dialed !== provider.line || blocked(attempts, provider.line, caller, t)) return offer(call);
      const result = incomingCall(readState(), { caller, dialed, code: digits ?? "" }, provider.line);
      if (result.kind === "retry") {
        return blocked(attempts, provider.line, caller, t, true) ? offer(call) : { kind: "retry" };
      }
      if (result.kind !== "connect") return offer(call);
      call.link = result;
      call.code = digits;
      call.step = "screen";
      return result;
    }
    if (step === "screen" && call.step === "screen") {
      call.child = sid;
      call.step = "accept";
      return { kind: "screen" };
    }
    if (step === "accept" && call.step === "accept" && call.child === sid) {
      call.step = "declined";
      const code = call.code;
      delete call.code;
      if (digits !== "1") return end;
      // Assignment or the buyer's contact could change while the phone rings.
      const link = incomingCall(readState(), { caller: call.caller, dialed: provider.line, code }, provider.line);
      if (link.kind !== "connect" || link.parcelId !== call.link.parcelId || link.driverId !== call.link.driverId ||
        link.to !== call.link.to || link.from !== call.link.from) return end;
      call.record = disputeRecord(link, new Date(t).toISOString(), 0);
      call.step = "connected";
      delete call.link;
      delete call.caller;
      return { kind: "accept" };
    }
    if (step === "ended" && (call.child !== sid || !call.record)) return end;
    if (step === "finish" || step === "ended") {
      if (!call.record) return offer(call);
      forget(id);
      const seconds = Math.max(0, Math.round((t - Date.parse(call.record.at)) / 1000));
      save({ ...call.record, seconds });
    }
    if (step === "support" && call.step === "support") {
      forget(id);
      if (digits === "0") return { kind: "help" };
    }
    return end;
  }

  return request => {
    const event = provider.decode(request);
    if (!event) return { status: 403, body: "" };
    return { status: 200, body: provider.render(advance(event), event) };
  };
}

// Bind to loopback explicitly when listening. No access log, request dump or recording.
export function webhook(handle) {
  return createServer(async (req, res) => {
    try {
      if (req.method !== "POST") return res.writeHead(405).end();
      let body = "";
      req.setEncoding("utf8");
      for await (const chunk of req) {
        body += chunk;
        if (body.length > 16384) return res.writeHead(413).end();
      }
      const result = handle({ path: req.url, body, signature: req.headers["x-twilio-signature"] });
      const json = typeof result.body !== "string";
      res.writeHead(result.status, { "Content-Type": json ? "application/json" : "text/xml; charset=utf-8",
        "Cache-Control": "no-store" });
      res.end(json ? JSON.stringify(result.body) : result.body);
    } catch {
      res.writeHead(500).end();
    }
  });
}
