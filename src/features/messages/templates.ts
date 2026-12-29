import { sayText } from "@/domain/demoText";
import type { Lang, Message, MessageTemplate, Text2 } from "@/domain";
import { showTrackingNumber } from "@/domain/trackingNumber";
import { pageAddress } from "@/features/tracking/share";
import {
  driverUpdateKind, failureOwner, failureReason, formatDay, formatMoney, formatTime,
  formatWindow, holdReason, role, translate, type Values,
} from "@/i18n";
import { copy, recipients, shortNotice, words } from "./strings";

type Raw = Message["values"];
type Template = (values: Raw, lang: Lang) => string;

// Isolates also keep the plain text readable when copied into a messaging app.
const ltr = (value: string) => `\u2066${value}\u2069`;
const money = (value: string, lang: Lang) => ltr(formatMoney(Number(value), lang));
const shop = (v: Raw, lang: Lang) => lang === "ar" && v.shopAr ? v.shopAr : sayText(v.shop, lang);

export function recipientName({ to, values }: Message, lang: Lang) {
  if (to.kind === "finance" || to.kind === "dispatch") return recipients[to.kind][lang];
  if (to.kind === "shop" && lang === "ar" && values.shopAr) return values.shopAr;
  return sayText(to.name, lang);
}

function windowText(value: string, lang: Lang) {
  if (!value) return words.noTime[lang];
  const [day, hours] = value.split(" ");
  const [from, to] = hours.split("-");
  return formatWindow({ day, from, to }, lang);
}

function time(day: string, hour: string, lang: Lang) {
  return [formatDay(day, lang), ltr(formatTime(hour, lang))].join(words.separator[lang]);
}

function update(v: Raw, lang: Lang) {
  if (v.kind === "checkpoint") return words.checkpoint[lang];
  if (v.kind === "running_late" && v.minutesLate) return translate(words.late, lang, { minutes: v.minutesLate });
  return (driverUpdateKind[v.kind as keyof typeof driverUpdateKind] ?? words.update)[lang];
}

const reasons: Record<string, Text2> = { ...failureReason, ...holdReason, other: words.review };
function delay(v: Raw, lang: Lang, audience: "buyer" | "shop") {
  if (v.reason === "buyer_refused") {
    return { reason: (audience === "buyer" ? words.refusal : words.refused)[lang], next: words.stopped[lang] };
  }
  // Avoid disclosing payment problems or internal review flags.
  const safe = v.reason === "no_money" ? words.review
    : v.reason === "area_paused" ? words.paused
    : audience === "buyer" && ["no_answer", "buyer_not_home"].includes(v.reason) ? words.noAnswer
    : reasons[v.reason];
  const next = v.next === audience
    ? audience === "shop" ? words.shopAction : words.buyerAction
    : words.wait;
  return { reason: (safe ?? words.review)[lang], next: next[lang] };
}

function message(key: MessageTemplate, values: (v: Raw, lang: Lang) => Values = () => ({})): Template {
  return (v, lang) => translate(copy[key], lang, {
    id: ltr(v.parcelId), shop: shop(v, lang), ...values(v, lang),
  }).trim();
}

const help = (support: string, lang: Lang) => " " + translate(words.support, lang, { support: ltr(support) });

function buyer(key: MessageTemplate, values: (v: Raw, lang: Lang) => Values): Template {
  const body = message(key, values);
  return (v, lang) => body(v, lang) + help(v.support, lang);
}

const delivery = (v: Raw, lang: Lang) => ({
  window: windowText(v.window, lang),
  payment: translate(words.due, lang, { amount: money(v.amount, lang) }),
});
const payment = (v: Raw, lang: Lang) => ({ amount: money(v.amount, lang), balance: money(v.balance, lang) });
const refund = (v: Raw, lang: Lang) => ({ amount: money(v.amount, lang), number: ltr(v.number) });
const payout = (v: Raw, lang: Lang) => ({
  amount: money(v.amount, lang), ids: ltr(v.parcelIds),
  reference: v.reference ? translate(words.reference, lang, { reference: ltr(v.reference) }) : "",
});

// Ends the sentence. Staff who do not see the number get only the full stop, and a web address
// gets none, because it could end up inside the link.
const tracking = (v: Raw) => ({
  tracking: v.tracking ? ": " + ltr(showTrackingNumber(v.tracking)) + (v.address ? " " + ltr(v.address) : ".") : ".",
});

export const templates: Record<MessageTemplate, Template> = {
  invite: message("invite", (v, lang) => ({
    roles: v.roles.split(", ").map(r => role[r as keyof typeof role][lang]).join(words.separator[lang]),
    expiry: time(v.expiresAt, v.expiresAt, lang),
  })),
  raise_fee_shop: message("raise_fee_shop", (v, lang) => ({ amount: money(v.amount, lang) })),
  pickup_accepted: message("pickup_accepted", (v, lang) => ({
    pickup: v.pickupAt ? translate(words.pickupAt, lang, { time: time(v.pickupAt, v.pickupAt, lang) }) + " " : "",
    window: windowText(v.window, lang),
  })),
  pickup_cancelled_shop: message("pickup_cancelled_shop"),
  pickup_cancelled_driver: message("pickup_cancelled_driver"),
  driver_assigned: message("driver_assigned", (v, lang) => {
    const windows = v.windows.split(", ");
    return {
      count: v.count,
      stops: v.parcelIds.split(", ").map((id, i) => [ltr(id), windowText(windows[i], lang)].join(" ")).join(" · "),
    };
  }),
  buyer_confirm_request: buyer("buyer_confirm_request", delivery),
  support_reply_buyer: buyer("support_reply_buyer", () => ({})),
  tracking_buyer: buyer("tracking_buyer", tracking),
  fee_changed_buyer: buyer("fee_changed_buyer", (v, lang) => ({ ...tracking(v), amount: money(v.amount, lang) })),
  buyer_out_for_delivery: buyer("buyer_out_for_delivery", delivery),
  delay_dispatch: message("delay_dispatch", (v, lang) => ({
    reason: reasons[v.reason]?.[lang] ?? (v.reason ? sayText(v.reason, lang) : words.review[lang]),
    owner: failureOwner[v.next as keyof typeof failureOwner][lang], window: windowText(v.window, lang),
  })),
  delay_shop: message("delay_shop", (v, lang) => delay(v, lang, "shop")),
  delay_buyer: buyer("delay_buyer", (v, lang) => delay(v, lang, "buyer")),
  delivery_revised: message("delivery_revised", (v, lang) => ({ window: windowText(v.window, lang) })),
  road_held: message("road_held"),
  road_resumed: message("road_resumed"),
  retry_buyer: buyer("retry_buyer", delivery),
  driver_update_buyer: buyer("driver_update_buyer", (v, lang) => ({ update: update(v, lang) })),
  driver_message_buyer: buyer("driver_message_buyer", () => ({})),
  driver_update_dispatch: message("driver_update_dispatch", (v, lang) => ({
    update: update(v, lang), window: windowText(v.window, lang),
  })),
  delivered_buyer: buyer("delivered_buyer", (v, lang) => ({ when: time(v.day, v.time, lang) })),
  delivered_shop: message("delivered_shop", (v, lang) => ({ when: time(v.day, v.time, lang), name: sayText(v.signedBy, lang) })),
  part_paid_shop: message("part_paid_shop", payment),
  balance_paid_shop: message("balance_paid_shop", payment),
  refund_buyer: buyer("refund_buyer", refund),
  refund_shop: message("refund_shop", refund),
  returned_shop: message("returned_shop", (v, lang) => ({ when: time(v.day, v.time, lang), name: sayText(v.receivedBy, lang) })),
  payout_paid: message("payout_paid", payout),
  payout_overdue_shop: message("payout_overdue_shop", payout),
  payout_overdue_finance: message("payout_overdue_finance", payout),
};

/** Buyer alerts retain the text only. Staff conversations may also include a channel and link. */
export type MessageBody = Pick<Message, "template" | "values" | "link"> & Partial<Pick<Message, "channel">>;

/** What a recipient taps in a tracking message. Only an email can turn the number itself into a link. */
export function trackingTap({ channel, values, link }: MessageBody) {
  if (!values.tracking || !channel || !link) return null;
  return channel === "email" ? showTrackingNumber(values.tracking) : pageAddress(link);
}

export function renderMessage(message: MessageBody, lang: Lang) {
  const address = message.channel === "email" ? null : trackingTap(message);
  return templates[message.template](address ? { ...message.values, address } : message.values, lang);
}

/** For one line in a list, where a link or the help number at the end would only be cut off. */
export function previewMessage(message: MessageBody, lang: Lang) {
  const text = templates[message.template](message.values, lang), { support } = message.values;
  const end = support ? help(support, lang) : "";
  return end && text.endsWith(end) ? text.slice(0, -end.length) : text;
}

export function noticeMessage(message: MessageBody, lang: Lang) {
  const { template, values } = message;
  if (template === "raise_fee_shop" || template === "pickup_accepted" || template === "pickup_cancelled_shop") {
    return translate(shortNotice[template], lang, {
      id: ltr(values.parcelId), amount: template === "raise_fee_shop" ? money(values.amount, lang) : "",
    });
  }
  return previewMessage(message, lang);
}
