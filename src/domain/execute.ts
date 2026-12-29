import { can } from "./access";
import { admin } from "./admin";
import { raiseFee } from "./board";
import { acceptOffer, passOffer } from "./offers";
import { buyer } from "./buyer";
import { readChat, sendChat } from "./chat";
import { carrier } from "./carrier";
import { Context, fail, RuleError, type Handlers } from "./context";
import { customers } from "./customers";
import { dispatch } from "./dispatch";
import { driver } from "./driver";
import { finance } from "./finance";
import { moneyStatus } from "./money";
import { online } from "./online";
import { photos } from "./photos";
import { pickups } from "./pickups";
import { updateCallCodes } from "./relay";
import { maskOwnCodes } from "./redaction";
import { shop } from "./shop";
import { importOrders } from "./orders";
import { shopSettings } from "./shopSettings";
import { newcomer, signup } from "./signup";
import type { Actor, AppState, Command, Env, Result } from "./types";

const handlers: Handlers = {
  ...shop, ...dispatch, ...driver, ...finance, ...carrier, ...admin, ...buyer, ...photos, ...shopSettings, ...pickups,
  ...signup, ...customers, sendChat, readChat, importOrders, acceptOffer, passOffer, raiseFee, ...online,
};

// Only execute's private copy and the fresh seed use this writer.
export function applyCommand(state: AppState, actor: Actor, command: Command, env: Env) {
  const person = actor.kind === "buyer"
    ? state.parcels.find(p => actor.token && p.buyerToken === actor.token)
    : actor.kind === "visitor" ? newcomer(actor, env)
    : state.users.find(u => u.id === actor.userId);
  if (!person) fail(actor.kind === "buyer" ? "not_found" : "not_allowed");
  // The sign-in store consumes a verified invitation before opening a session.
  const accepting = command.type === "acceptInvite" && "roles" in person &&
    person.status === "invited" && person.id === command.userId;
  // A driver waiting for approval may still sign out of their own phone.
  const leaving = command.type === "signOutDevice" && actor.kind === "user" && actor.userId === command.userId;
  if (!accepting && !leaving && !can(state, actor, command.type)) {
    if (command.type === "approvePayout" && "roles" in person && person.status === "active" &&
      state.payouts.some(b => b.id === command.payoutId && b.preparedBy === person.id)) {
      fail("own_payout");
    }
    fail("not_allowed");
  }
  const ctx = new Context(state, person, command.type, env);
  // TypeScript loses the link between the discriminant and the selected handler here.
  const handle = handlers[command.type] as (ctx: Context, command: Command) => void;
  handle(ctx, command);
  if (ctx.ignored) return false;
  updateCallCodes(state, ctx.changed, env);
  for (const p of ctx.changed) p.money = moneyStatus(p, state.payouts);
  // A plan records each changed assignment separately.
  if (command.type !== "shareLocation" && command.type !== "stopSharingLocation" && command.type !== "setOnline" && command.type !== "applyPlan" && command.type !== "readChat") {
    ctx.writeAudit();
  }
  return true;
}

// Free text may be forwarded to other people or copied into a report.
const freeText = ["text", "note", "reason", "landmark", "receivedBy", "signedBy", "partReason"];
function hideOwnCodes(state: AppState, actor: Actor, item: object) {
  const fields = item as Record<string, unknown>;
  for (const key of freeText) {
    const value = fields[key];
    if (typeof value === "string") fields[key] = maskOwnCodes(state, actor, value);
  }
}

export function execute(state: AppState, actor: Actor, command: Command, env: Env): Result<AppState> {
  // Failed batches discard the draft, including messages, events and sequence numbers.
  const draft = structuredClone(state);
  try {
    const input = structuredClone(command);
    hideOwnCodes(state, actor, input);
    if (input.type === "endShift" && input.carry) hideOwnCodes(state, actor, input.carry);
    const changed = applyCommand(draft, actor, input, env);
    return { ok: true, value: changed ? draft : state };
  } catch (error) {
    if (error instanceof RuleError) return { ok: false, error: error.detail };
    throw error;
  }
}
