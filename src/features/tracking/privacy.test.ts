import { beforeEach, expect, it } from "vitest";
import { buyerView, parcelFor, searchParcels, type Actor, type AppState, type Lang, type Parcel } from "@/domain";
import { Context } from "@/domain/context";
import { conversationsFor } from "@/domain/conversations";
import { admin, dispatch, fixture, owner, user } from "@/domain/fixtures";
import { publicTracking } from "@/domain/publicTracking";
import { feeChanged, sendTracking, trackingFor } from "@/domain/trackingMessage";
import { showTrackingNumber } from "@/domain/trackingNumber";
import { renderMessage } from "@/features/messages/templates";
import { sendLinks, trackingText } from "./share";

const languages: Lang[] = ["en", "ar"];
let state: AppState;

/** The sample data, with tracking and then a new total sent for every parcel. */
beforeEach(() => {
  const f = fixture(true);
  state = structuredClone(f.s);
  const ctx = new Context(state, state.users.find(u => u.id === owner)!, "createParcel", f.env);
  for (const p of state.parcels) {
    // One that can be found in any text, and is never part of another.
    p.buyerToken = `private-${p.id}-`;
    sendTracking(ctx, p);
    feeChanged(ctx, p);
  }
});

function messages(actor: Actor | null, p: Parcel) {
  return conversationsFor(state, actor).flatMap(thread => thread.entries)
    .flatMap(entry => entry.type === "message" && entry.message.parcelId === p.id ? [entry.message] : []);
}

/** Everything the tracking work lets somebody read about a parcel, in the words they get to see. */
function readable(actor: Actor | null, p: Parcel) {
  const own = actor && trackingFor(state, actor, p.id);
  const texts = own ? languages.map(lang => trackingText(own, lang)) : [];
  const sent = messages(actor, p);
  return JSON.stringify([
    publicTracking(state, p.trackingNumber), actor && searchParcels(state, actor, p.trackingNumber),
    own, texts, texts.map(text => sendLinks(own!.contacts, text)),
    sent, sent.flatMap(message => languages.map(lang => renderMessage(message, lang))),
  ]);
}

it("gives a private link to no sample account except dispatch, and only in the areas it covers", () => {
  function check(covers: (p: Parcel) => boolean) {
    for (const { id } of [...state.users, { id: "nobody" }]) {
      for (const p of state.parcels) {
        expect(readable(user(id), p).includes(p.buyerToken), `${id} ${p.id}`).toBe(id === dispatch && covers(p));
      }
    }
  }
  check(() => true);
  state.users.find(u => u.id === dispatch)!.areaIds = ["hebron"];
  check(p => p.buyer.areaId === "hebron");
  // Someone with only the number, someone signing up with the customer's phone, and the customer,
  // who has the link already.
  for (const p of state.parcels) {
    for (const actor of [null, { kind: "visitor", phone: p.buyer.phone! }, { kind: "buyer", token: p.buyerToken }] as const) {
      expect(readable(actor, p), p.id).not.toContain(p.buyerToken);
    }
    expect(buyerView(state, p.buyerToken)?.trackingNumber).toBe(p.trackingNumber);
  }
});

it("shows a tracking number in a message only to people who see it on the parcel", () => {
  const readers = new Set<string>();
  for (const { id } of state.users) {
    for (const p of state.parcels) {
      const sent = messages(user(id), p);
      const told = sent.some(message => message.template === "tracking_buyer");
      if (told) readers.add(id);
      const sees = told && !!parcelFor(state, user(id), p.id)?.trackingNumber;
      expect(sees, `${id} ${p.id}`).toBe(id === dispatch);
      const text = JSON.stringify([sent, sent.map(message => renderMessage(message, "en"))]);
      expect(text.includes(p.trackingNumber), `${id} ${p.id}`).toBe(sees);
      expect(text.includes(showTrackingNumber(p.trackingNumber)), `${id} ${p.id}`).toBe(sees);
    }
  }
  expect([...readers]).toEqual([owner, admin, dispatch]);
});
