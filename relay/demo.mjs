import assert from "node:assert/strict";
import { once } from "node:events";
import { createRelay, webhook } from "./service.mjs";
import { example, pretend } from "./pretend.mjs";

const { state, driverCode, buyerCode, driver, buyer } = example();
const records = [];
let time = Date.parse("2026-12-25T09:00:00Z");
const provider = pretend();
const server = webhook(createRelay({ provider, attempts: new Map(), readState: () => state, now: () => time, save: row => records.push(row) }));
server.listen(0, "127.0.0.1");
await once(server, "listening");
try {
  for (const [caller, target, code] of [[driver, buyer, driverCode], [buyer, driver, buyerCode]]) {
    async function step(path, expected, digits, sid = "call") {
      const res = await fetch("http://127.0.0.1:" + server.address().port + path, {
        method: "POST", body: JSON.stringify({ caller, sid, digits }),
      });
      assert.equal(res.status, 200);
      const decision = await res.json();
      assert.equal(decision.kind, expected);
      return decision;
    }
    await step("/voice", "ask");
    const leg = await step("/code", "connect", code);
    assert.equal(leg.callerId, provider.line);
    assert.equal(leg.to, target);
    await step("/screen/call", "screen", undefined, "child");
    await step("/accept/call", "accept", "1", "child");
    time += 45000;
    await step("/finish", "end");
  }
  assert.equal(records.length, 2);
  console.log("Simulated calls complete", records);
} finally {
  server.close();
}
