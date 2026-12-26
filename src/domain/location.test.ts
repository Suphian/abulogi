import { expect, it } from "vitest";
import { admin, driver, other, user } from "./fixtures";
import { createSeedState, execute, type AppState, type Command } from "./index";

let id = 0;
const env = { now: () => new Date("2026-12-25T10:00:00Z"), newId: () => "id-" + ++id };

function sharing(source: "phone" | "pretend"): AppState {
  const seed = createSeedState(env);
  const sessions = [{ id: "device", device: "Phone", lastSeenAt: "2026-12-25T09:00:00Z" }];
  return {
    ...seed,
    driverLocations: [driver, other].map(userId => ({ userId, source, lat: 31.53, lng: 35.1, at: "2026-12-25T10:00:00Z" })),
    users: seed.users.map(u => u.id === driver ? { ...u, sessions } : u),
  };
}

function run(state: AppState, by: string, command: Command) {
  const result = execute(state, user(by), command, env);
  if (!result.ok) throw new Error(result.error.code);
  return result.value;
}

const endings: [string, string, Command][] = [
  ["signs out", driver, { type: "signOutDevice", userId: driver, sessionId: "device" }],
  ["signs out everywhere", driver, { type: "signOutEverywhere", userId: driver }],
  ["is signed out by an admin", admin, { type: "signOutDevice", userId: driver, sessionId: "device" }],
  ["gets a new phone number", admin, { type: "changePhone", userId: driver, phone: "0599000098", verifiedWith: "Call" }],
  ["gets a new area", admin, { type: "changeRoles", userId: driver, roles: ["driver"], areaIds: ["hebron"] }],
  ["is suspended", admin, { type: "suspendUser", userId: driver }],
];

it.each(endings)("forgets a phone's position when its driver %s, and nobody else's", (_, by, command) => {
  expect(run(sharing("phone"), by, command).driverLocations.map(l => l.userId)).toEqual([other]);
});

it("keeps pretend positions, so the demo map survives a change of person", () => {
  const state = run(sharing("pretend"), driver, { type: "signOutDevice", userId: driver, sessionId: "device" });
  expect(state.driverLocations).toHaveLength(2);
});
