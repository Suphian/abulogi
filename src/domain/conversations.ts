import { active, assigned, currentBuyerIssue, dispatchScope, has, inArea, managesArea, seesParcel, seesShopMoney, shopOf } from "./access";
import { boardNoticesFor } from "./board";
import { buyerKey, buyerKeys, contactKey, identityFor, personFor } from "./identity";
import { issuesFor } from "./reads";
import { privateText } from "./redaction";
import type { Actor, AppState, Id, Issue, Message, Parcel, Text2, User } from "./types";

type Participant = { kind: Message["to"]["kind"]; name?: Text2 | string };
type Entry = { id: Id; at: string; parcelIds: Id[] } & (
  | { type: "message"; message: Message }
  | { type: "question"; issueId: Id; from: "shop" | "dispatch" | "buyer"; text: string; open: boolean; canAnswer: boolean }
  | { type: "answer"; text: string }
);

export type Conversation = Participant & { entries: Entry[]; last: Entry; needsAnswer: boolean };
export type ConversationEntry = Entry;
export const questionId = (id: Id) => "question-" + id;
export const answerId = (id: Id) => "answer-" + id;

function question(issue: Issue, user: User, parcel: Parcel, shopAsked: boolean): Entry {
  const open = issue.status === "open";
  return {
    id: questionId(issue.id), type: "question", issueId: issue.id, at: issue.openedAt,
    parcelIds: [parcel.id], from: issue.openedBy === "buyer" ? "buyer" : shopAsked ? "shop" : "dispatch", text: issue.note, open,
    canAnswer: open && dispatchScope(user, parcel.buyer.areaId),
  };
}

// Assignments can cover several areas in one message. Keep each window paired
// with its parcel when a restricted dispatcher or a reassigned driver reads it.
function assignment(message: Message, ids: Id[], allowed: (id: Id) => boolean) {
  const windows = message.values.windows.split(", ");
  const stops = ids.flatMap((id, i) => allowed(id) ? [{ id, window: windows[i] }] : []);
  if (!stops.length) return null;
  return { ...message, values: { ...message.values, count: String(stops.length),
    parcelIds: stops.map(s => s.id).join(", "), windows: stops.map(s => s.window).join(", ") } };
}

export function conversationsFor(state: AppState, actor: Actor | null, now?: Date): Conversation[] {
  const user = actor && active(state, actor);
  if (!actor || !user) return [];
  const admin = has(user, "owner", "admin");
  const own = shopOf(state, user);
  // Index only for joins. No parcel objects leave this read. Building the
  // full driver history for each parcel here would repeat the snapshot work.
  const parcels = new Map(state.parcels.filter(p => seesParcel(state, user, p)).map(p => [p.id, p]));
  const shops = new Map(state.shops.map(s => [s.id, s]));
  const threads = new Map<string, Participant & { entries: Entry[] }>();

  function add(key: string, person: Participant, entry: Entry) {
    const thread = threads.get(key) ?? { ...person, entries: [] };
    thread.entries.push(entry);
    threads.set(key, thread);
  }
  function addShop(id: Id, entry: Entry) {
    const shop = shops.get(id);
    if (shop) add("shop-" + id, { kind: "shop", name: shop.name }, entry);
  }

  const notices = now && own ? boardNoticesFor(state, actor, now) : [];
  for (const message of [...state.messages, ...notices]) {
    const { id, at, to, values } = message;
    const parcel = message.parcelId && parcels.get(message.parcelId);
    const parcelIds = message.parcelId ? [message.parcelId] : values.parcelIds?.split(", ").filter(Boolean) ?? [];
    const entry = { id, at, parcelIds, type: "message" as const, message };
    switch (to.kind) {
      case "buyer": {
        if (!parcel || !managesArea(user, parcel.buyer.areaId)) break;
        const sentTo = contactKey(to.address);
        if (!sentTo || !buyerKeys(parcel.buyer).includes(sentTo)) break;
        // Only dispatch with access to this specific parcel can open its private link.
        const link = has(user, "dispatcher") && inArea(user, parcel.buyer.areaId) && parcel.buyerToken
          ? "/b/" + encodeURIComponent(parcel.buyerToken) : undefined;
        add("buyer-" + buyerKey(parcel.buyer), { kind: "buyer", name: parcel.buyer.name }, {
          ...entry, message: { ...message, link,
            values: values.tracking ? { ...values, tracking: link ? parcel.trackingNumber : "" } : values },
        });
        break;
      }
      case "shop": {
        if (message.parcelId) {
          if (parcel && (managesArea(user, parcel.buyer.areaId) || own?.id === parcel.shopId)) {
            addShop(parcel.shopId, entry);
          }
        } else if ((admin || own?.id === values.shopId) && seesShopMoney(state, user, values.shopId) &&
          parcelIds.every(id => parcels.get(id)?.shopId === values.shopId)) {
          addShop(values.shopId, entry);
        }
        break;
      }
      case "driver": {
        const identity = identityFor(to.address);
        const driver = identity ? personFor(state.users, identity)
          : state.users.find(u => !u.phone && u.id === to.address);
        if (!driver || !has(driver, "driver")) break;
        // A cancellation is still addressed to the former driver, who no longer has a stop to open.
        if (message.template === "pickup_cancelled_driver") {
          const staff = parcel && managesArea(user, parcel.buyer.areaId);
          if (staff || driver.id === user.id) {
            add("driver-" + driver.id, { kind: "driver", name: driver.name },
              { ...entry, parcelIds: staff ? parcelIds : [] });
          }
          break;
        }
        const scoped = assignment(message, parcelIds, id => {
          const p = parcels.get(id);
          return !!p && (managesArea(user, p.buyer.areaId) || (driver.id === user.id && assigned(p, user.id)));
        });
        if (scoped) add("driver-" + driver.id, { kind: "driver", name: driver.name }, {
          ...entry, message: scoped, parcelIds: scoped.values.parcelIds.split(", "),
        });
        break;
      }
      case "dispatch": {
        if (!parcel) break;
        // A driver's quick update is addressed to the dispatch team. Attribute
        // it to its author at the time, even if the run was reassigned later.
        const update = message.template === "driver_update_dispatch" &&
          parcel.history.find(e => e.type === "driver_update" && e.at === at && e.update?.kind === values.kind);
        const driver = update && state.users.find(u => u.id === update.by);
        if (driver && (managesArea(user, parcel.buyer.areaId) ||
          (driver.id === user.id && has(user, "driver") && assigned(parcel, user.id)))) {
          add("driver-" + driver.id, { kind: "driver", name: driver.name }, entry);
        } else if (managesArea(user, parcel.buyer.areaId)) {
          add("dispatch", { kind: "dispatch" }, entry);
        }
        break;
      }
      case "finance":
        if ((admin || has(user, "finance")) && parcelIds.every(id => parcels.has(id))) {
          add("finance", { kind: "finance" }, entry);
        }
        break;
      case "user": {
        if (!admin) break;
        const identity = identityFor(to.address);
        const invited = identity ? personFor(state.users, identity) : undefined;
        add("user-" + (identity ?? to.address), { kind: "user", name: invited?.name ?? to.name }, entry);
        break;
      }
    }
  }

  for (const issue of issuesFor(state, actor)) {
    const parcel = parcels.get(issue.parcelId);
    if (!parcel) continue;
    const author = state.users.find(u => u.id === issue.openedBy);
    const buyer = issue.openedBy === "buyer";
    if (buyer && !currentBuyerIssue(state, issue)) continue;
    const append = (entry: Entry) => buyer
      ? add("buyer-" + (buyerKey(parcel.buyer) ?? parcel.id), { kind: "buyer", name: parcel.buyer.name }, entry)
      : addShop(parcel.shopId, entry);
    append(question(issue, user, parcel, author?.shopId === parcel.shopId));
    if (issue.status === "resolved" && issue.resolution && issue.resolvedAt) {
      append({ type: "answer", id: answerId(issue.id), at: issue.resolvedAt,
        parcelIds: [parcel.id], text: issue.resolution });
    }
  }

  const result = Array.from(threads.values(), thread => {
    thread.entries.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
    return { ...thread, last: thread.entries.at(-1)!,
      needsAnswer: thread.entries.some(entry => entry.type === "question" && entry.open) };
  }).sort((a, b) => Date.parse(b.last.at) - Date.parse(a.last.at));
  return privateText(state, actor, result);
}
