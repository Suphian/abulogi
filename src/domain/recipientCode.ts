import { issue, verify, type CodeView, type Verification } from "./challenge";
import { emailFor } from "./identity";
import { fullNumber } from "./phone";
import { driverReachable, parcelBy } from "./publicTracking";
import { trackingContact } from "./trackingMessage";
import { digest, onlyDigits } from "./trackingNumber";
import type { AppState, Env } from "./types";

/**
 * "Contact driver" on the public page first sends the recipient a code, because the shop and the
 * driver know their phone and email too. It follows the rules of a sign-in code, and adds a limit
 * for the whole delivery that no wait starts again.
 *
 * All of this is pretend, in the visitor's own browser. The real version has to make, send and
 * check the code on the server.
 */
const most = { codes: 5, wrong: 10 };

/** Held only by the tab that asked. Showing the code there stands in for the recipient's phone. */
export interface SentCode {
  number: string;
  /** Random. The code is worth nothing without it, so nobody else can use one they saw. */
  key: string;
  code: string;
  to: NonNullable<CodeView["to"]>;
}

/** Enough to know your own phone or email by, and too little to learn somebody else's. */
function mostlyHidden(address: string) {
  const [name, domain] = emailFor(address)?.split("@") ?? [];
  if (name && domain) return `${name[0]}•••@${domain[0]}•••${domain.slice(domain.lastIndexOf("."))}`;
  return `${fullNumber(address)?.slice(0, 4) ?? ""} •• ••• ••${onlyDigits(address).slice(-2)}`.trim();
}

/**
 * Kept in place of the code, so nobody who can read the saved data learns it. The same seal takes
 * the code, the key of the visitor who asked, and the address it went to. A corrected phone number
 * therefore cancels a code that is already on its way to the wrong one.
 */
function seal(address: string, key: string, code: string) {
  return String(digest([address, key, code].join(" ")));
}

function deliveryFor(state: AppState, input: string) {
  const p = parcelBy(state, input);
  const contact = p && driverReachable(p) ? trackingContact(p.buyer) : null;
  if (!p || !contact) return null;
  const row = state.recipientCodes?.find(row => row.parcelId === p.id) ?? { parcelId: p.id, asked: 0, wrong: 0, sent: null };
  return { p, contact, row, last: row.asked >= most.codes || row.wrong >= most.wrong };
}

function save(state: AppState, row: NonNullable<AppState["recipientCodes"]>[number]): AppState {
  return { ...state, recipientCodes: [...(state.recipientCodes ?? []).filter(r => r.parcelId !== row.parcelId), row] };
}

/** Sends nothing while a wait is on, or once the delivery has had all its codes. */
export function askForCode(state: AppState, input: string, env: Env): { state: AppState; sent: SentCode | null } {
  const found = deliveryFor(state, input);
  if (!found || found.last) return { state, sent: null };
  const { p, contact, row } = found;
  const key = env.newId();
  const code = String(digest(env.newId()) % 1_000_000).padStart(6, "0");
  const sent = issue(row.sent, seal(contact.address, key, code), env.now().getTime());
  if (sent === row.sent) return { state, sent: null };
  return {
    state: save(state, { ...row, asked: row.asked + 1, sent }),
    sent: { number: p.trackingNumber, key, code, to: { channel: contact.channel, address: mostlyHidden(contact.address) } },
  };
}

/** A failed command would throw its changes away and never count the mistake, so this returns the next state itself. */
export function checkCode(state: AppState, input: string, key: string, answer: string, now: Date): {
  state: AppState; status: Verification["status"]; path?: string;
} {
  const found = deliveryFor(state, input);
  if (!found) return { state, status: "expired" };
  const { p, contact, row } = found;
  const { status, challenge } = verify(row.sent, seal(contact.address, key, answer), now.getTime());
  if (challenge === row.sent) return { state, status };
  const wrong = row.wrong + (status === "incorrect" || status === "locked" ? 1 : 0);
  // After the last mistake there is nothing left to wait for.
  const next = save(state, { ...row, wrong, sent: wrong < most.wrong ? challenge : null });
  return { state: next, status, ...(status === "valid" && { path: "/b/" + encodeURIComponent(p.buyerToken) }) };
}

/** The newest code as one visitor may see it. Only the one who asked gets the code and where it went. */
export function codeView(state: AppState, input: string, mine: SentCode | null): CodeView | null {
  const found = deliveryFor(state, input);
  if (!found) return null;
  const { contact, row, last } = found;
  const own = !!mine && row.sent?.code === seal(contact.address, mine.key, mine.code);
  return { issuedAt: 0, failures: 0, lockedUntil: 0, ...row.sent, code: own ? mine.code : "", ...(own && { to: mine.to }), last };
}
