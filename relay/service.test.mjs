import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test from "node:test";
import { createRelay } from "./service.mjs";
import { pretend, example } from "./pretend.mjs";
import { twilio } from "./twilio.mjs";

function setup(provider = pretend()) {
  const { state, driverCode: code, buyerCode, driver, buyer } = example();
  let clock = Date.parse("2026-12-25T09:00:00Z");
  const records = [];
  const attempts = new Map();
  const restart = () => createRelay({ provider, attempts, readState: () => state, now: () => clock, save: row => records.push(row) });
  return { state, records, code, buyerCode, driver, buyer, attempts, restart, handle: restart(), tick: seconds => { clock += seconds * 1000; } };
}

test("pretend carrier prompts, screens voicemail, bridges, then writes only one minimal record", () => {
  const { handle, records, code, driver, buyer, tick } = setup();
  const send = (path, digits, sid = "one") => handle({ path, sid, caller: driver, digits }).body;
  assert.equal(send("/voice").kind, "ask");
  assert.equal(send("/code", "123").kind, "retry");
  const dial = send("/code", code);
  assert.equal(dial.to, buyer);
  assert.equal(dial.callerId, pretend().line);
  assert.equal(send("/screen/one", undefined, "two").kind, "screen");
  tick(7);
  assert.equal(send("/accept/one", "1", "two").kind, "accept");
  tick(42);
  assert.equal(send("/finish").kind, "end");
  send("/finish");
  assert.deepEqual(records, [{ driverId: "u-driver-1", parcelId: "ABU-1020", from: "driver",
    at: "2026-12-25T09:00:07.000Z", seconds: 42 }]);
});

test("wrong attempts survive redial, concurrent calls and relay restart, without denying support", () => {
  const f = setup();
  let handle = f.handle;
  const call = (sid, path, digits, caller = f.buyer) => handle({ sid, path, caller, digits }).body.kind;
  assert.equal(call("pending", "/voice"), "ask");
  for (const sid of ["a", "b", "c"]) {
    const phone = sid === "b" ? "+972" + f.buyer.slice(1) : f.buyer;
    assert.equal(call(sid, "/voice", undefined, phone), "ask");
    assert.equal(call(sid, "/code", "100020", phone), sid === "c" ? "support" : "retry");
    if (sid === "a") handle = f.restart();
    if (sid === "b") assert.equal(call("parallel", "/voice"), "ask");
  }
  assert.equal(call("parallel", "/code", f.buyerCode), "support");
  handle = f.restart();
  assert.equal(call("again", "/voice"), "support");
  assert.equal(call("again", "/support", "0"), "help");
  assert.equal(call("other", "/voice", undefined, f.driver), "ask");
  assert.equal(call("other", "/code", f.code, f.driver), "connect");
  f.tick(899);
  assert.equal(call("still", "/voice"), "support");
  f.tick(1);
  assert.equal(call("later", "/voice"), "ask");
  assert.equal(call("later", "/code", f.buyerCode), "connect");
});

test("the line budget is shared across callers, never across lines", () => {
  const f = setup();
  const p = f.state.parcels.find(p => p.id === "ABU-1020");
  for (let i = 0; i < 30; i++) {
    const caller = p.buyer.phone = "056900" + (8000 + i);
    const sid = "call" + i;
    assert.equal(f.handle({ sid, caller, path: "/voice" }).body.kind, "ask");
    const result = f.handle({ sid, caller, path: "/code", digits: "wrong" }).body.kind;
    assert.equal(result, i === 29 ? "support" : "retry");
  }
  const event = { sid: "next", caller: f.driver, path: "/voice" };
  assert.equal(f.restart()(event).body.kind, "support");
  const provider = { ...pretend(), line: "+00000000001" };
  const other = createRelay({ provider, attempts: f.attempts, readState: () => f.state,
    now: () => Date.parse("2026-12-25T09:00:00Z"), save: () => {} });
  assert.equal(other({ ...event, dialed: provider.line }).body.kind, "ask");
  f.tick(900);
  assert.equal(f.restart()(event).body.kind, "ask");
});

test("support needs an explicit choice and stale calls cannot connect", () => {
  const { handle, records, state, buyerCode: code, buyer, tick } = setup();
  const send = (sid, path, digits) => handle({ sid, path, caller: buyer, digits }).body.kind;
  assert.equal(send("a", "/voice"), "ask");
  for (const kind of ["retry", "retry", "support"]) assert.equal(send("a", "/code", ""), kind);
  assert.notEqual(send("a", "/code", code), "connect");
  assert.equal(send("a", "/support", "0"), "help");
  tick(900);
  assert.equal(send("b", "/voice"), "ask");
  assert.equal(send("b", "/code", code), "connect");
  assert.equal(send("c", "/screen/b"), "screen");
  assert.equal(send("c", "/accept/b", ""), "end");
  assert.equal(send("b", "/finish"), "support");
  assert.equal(send("d", "/voice"), "ask");
  assert.equal(send("d", "/code", code), "connect");
  assert.equal(send("e", "/screen/d"), "screen");
  state.parcels.find(p => p.id === "ABU-1020").status = "delivered";
  assert.equal(send("e", "/accept/d", "1"), "end");
  tick(3600);
  assert.equal(send("d", "/finish"), "end");
  assert.deepEqual(records, []);
});

test("signed Twilio POSTs use the configured line on both legs and never record or speak a number", () => {
  assert.throws(() => twilio({}));
  const env = { TWILIO_AUTH_TOKEN: "test-only", TWILIO_ACCOUNT_SID: "ACdemo", RELAY_ORIGIN: "https://example.test",
    RELAY_NUMBER: "+97220000000", RELAY_SUPPORT: "+97220000001", RELAY_PREFIX: "+972" };
  const { handle, code, driver, buyer, tick, records } = setup(twilio(env));
  function post(path, fields = {}, tamper = false) {
    const params = { AccountSid: env.TWILIO_ACCOUNT_SID, CallSid: "CAone", To: env.RELAY_NUMBER,
      From: env.RELAY_PREFIX + driver.slice(1), ...fields };
    const raw = env.RELAY_ORIGIN + path + Object.keys(params).sort().map(k => k + params[k]).join("");
    const signature = createHmac("sha1", env.TWILIO_AUTH_TOKEN).update(raw).digest("base64");
    return handle({ path, signature, body: new URLSearchParams({ ...params, ...(tamper && { From: "anonymous" }) }).toString() });
  }
  assert.equal(post("/voice", {}, true).status, 403);
  assert.equal(post("/voice", { AccountSid: "another" }).status, 403);
  assert.equal(post("/voice", { To: env.RELAY_SUPPORT }).status, 403);
  assert.match(post("/voice").body, /<Gather/);
  const dial = post("/code", { Digits: code }).body;
  assert.ok(dial.includes('callerId="' + env.RELAY_NUMBER + '"'));
  assert.ok(dial.includes('url="/screen/CAone"'));
  assert.ok(dial.includes('statusCallback="/ended/CAone"'));
  assert.ok(dial.includes(env.RELAY_PREFIX + buyer.slice(1)));
  assert.ok(!dial.includes(driver.slice(1)));
  assert.doesNotMatch(dial, /record|<Say/i);
  assert.match(post("/screen/CAone", { CallSid: "CAtwo" }).body, /<Gather/);
  assert.match(post("/accept/CAone", { CallSid: "CAtwo", Digits: "1" }).body, /<Response\s*\/>/);
  tick(19);
  // The original caller might hang up first, in which case Dial's action
  // cannot be relied on. Count the child event once across either ordering.
  post("/ended/CAone", { CallSid: "CAunrelated" });
  assert.deepEqual(records, []);
  post("/ended/CAone", { CallSid: "CAtwo", To: env.RELAY_PREFIX + buyer.slice(1) });
  assert.equal(records[0].seconds, 19);
  post("/finish");
  assert.equal(records.length, 1);
  assert.match(post("/voice", { CallSid: "CAother", From: "anonymous" }).body, /\/support/);
  const help = post("/support", { CallSid: "CAother", From: "anonymous", Digits: "0" }).body;
  assert.ok(help.includes(env.RELAY_SUPPORT) && help.includes('callerId="' + env.RELAY_NUMBER + '"'));
});
