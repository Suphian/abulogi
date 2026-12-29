import { expect, it } from "vitest";
import { create, dispatch, draft, driver, fixture, proof, receipt, shop, user, window } from "./fixtures";
import { buyerView, exceptionsFor, issuesFor } from "./index";

it("keeps the original time until dispatch accepts a new day, then asks for availability again", () => {
  const f = fixture();
  const parcelId = f.out();
  const buyer = { kind: "buyer", token: f.parcel().buyerToken } as const;
  const page = () => buyerView(f.s, buyer.token)!;
  const pending = () => exceptionsFor(f.s, user(dispatch), f.now).some(item => item.kind === "reschedule");
  f.run(buyer, { type: "buyerConfirm" });
  expect(page().reply.state).toBe("confirmed");
  f.blocked(buyer, { type: "buyerReschedule", preferredDay: "2026-02-30" }, "missing_field");
  // Midnight has passed in Hebron, even though UTC is still on the original day.
  f.now.setTime(Date.parse("2026-12-25T22:15:00Z"));
  f.blocked(buyer, { type: "buyerReschedule", preferredDay: window.day }, "wrong_status");
  expect(page().reply.state).toBe("confirmed");
  const day = "2026-12-26";
  f.run(buyer, { type: "buyerReschedule", preferredDay: day, note: "After ten" });
  expect(page().window).toEqual({ ...window, from: "12:00", to: "15:00" });
  expect(pending()).toBe(true);
  f.run(dispatch, { type: "changeWindow", parcelId, window: { ...window, day } });
  expect(pending()).toBe(false);
  expect(page().reply.state).toBe("waiting");
  expect(page().alerts[0]).toMatchObject({ template: "buyer_confirm_request", values: { window: day + " 10:00-13:00" } });
  f.run(buyer, { type: "buyerConfirm" });
  f.run(driver, { type: "completeDelivery", parcelId, receipt, ...proof });
  f.blocked(buyer, { type: "buyerReschedule", preferredDay: day }, "wrong_status");
});

it("keeps support questions separate from complaints and notifies the buyer privately when answered", () => {
  const f = fixture();
  f.out();
  const buyer = { kind: "buyer", token: f.parcel().buyerToken } as const;
  const page = () => buyerView(f.s, buyer.token)!;
  const question = { type: "buyerSupport", note: "Can I collect it?" } as const;
  f.blocked(buyer, { ...question, note: "  " }, "missing_field");
  f.run(buyer, { type: "buyerComplaint", note: "Wrong item" });
  f.run(buyer, question);
  f.blocked(buyer, question, "wrong_status");
  expect(issuesFor(f.s, user(shop))).toEqual([]);
  expect(page().support).toMatchObject([{ note: question.note, status: "open" }]);
  const issueId = issuesFor(f.s, user(dispatch)).find(i => i.kind === "help")!.id;
  const resolution = "Yes, with the driver";
  f.run(dispatch, { type: "resolveIssue", issueId, resolution });
  expect(page().support[0]).toMatchObject({ resolution, resolvedAt: f.now.toISOString() });
  expect(page().complaints).toMatchObject([{ note: "Wrong item", status: "open" }]);
  expect(page().alerts[0].template).toBe("support_reply_buyer");
  expect(JSON.stringify(page().alerts)).not.toContain(resolution);
  f.run(buyer, { ...question, note: "When do you close?" });
  expect(page().support.map(i => i.status)).toEqual(["open", "resolved"]);
});

it("does not forward a previous recipient's feedback or reply notifications after a phone correction", () => {
  const f = fixture();
  f.run(shop, create);
  const { id: parcelId, buyerToken: token } = f.parcel();
  const buyer = { kind: "buyer", token } as const;
  f.run(buyer, { type: "buyerRating", stars: 4 });
  expect(f.s.feedback?.[0].ratedAt).toBe(f.now.toISOString());
  f.run(buyer, { type: "buyerSupport", note: "When will you arrive?" });
  const issueId = f.s.issues[0].id;
  f.run(shop, { type: "editParcel", parcelId, draft: { ...draft, buyer: { ...draft.buyer, phone: "0599000098" } } });
  f.run(dispatch, { type: "resolveIssue", issueId, resolution: "At eleven" });
  expect(buyerView(f.s, token)).toBeNull();
  expect(buyerView(f.s, f.parcel().buyerToken)).toMatchObject({ alerts: [], support: [], stars: undefined });
});

it("splits what is due at the door into the item and the delivery, and never into more than that", () => {
  const f = fixture();
  const page = () => buyerView(f.s, f.parcel().buyerToken)!;
  f.run(shop, create);
  const { amountDueAgorot, feeAgorot } = f.parcel();
  expect(feeAgorot).toBeGreaterThan(0);
  expect(page()).toMatchObject({ amountDueAgorot, feeAgorot, itemAgorot: amountDueAgorot - feeAgorot, size: draft.size });
  // The shop has the money for the item already and still pays for the delivery itself.
  const prepaid = fixture();
  prepaid.run(shop, { ...create, draft: { ...draft, payment: "prepaid", amountDueAgorot: 0 } });
  expect(buyerView(prepaid.s, prepaid.parcel().buyerToken)).toMatchObject({ amountDueAgorot: 0, feeAgorot: 0, itemAgorot: 0 });
});
