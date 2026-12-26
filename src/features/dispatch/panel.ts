import { dayOf, nextStep, type AppState, type DayBoard, type DayPlace, type ExceptionItem, type Lang, type Parcel,
  type RunView, type User } from "@/domain";
import { openedByShop } from "@/domain/access";
import { windowEnd } from "@/domain/rules";
import { failureOwner, failureReason, formatDay, formatTime, formatWindow, holdReason, translate } from "@/i18n";
import { words } from "@/components/strings";
import { problem } from "./ExceptionsScreen";
import type { Action } from "./ParcelActions";
import { panelWords as w, s } from "./strings";

type Drivers = readonly Pick<User, "id" | "name">[];

/** Only the shop and hub can be waiting for the next driver. On the road,
 * the handoff tells us who actually has the parcel. */
export function parcelSentence(p: Parcel, drivers: Drivers, lang: Lang) {
  const step = nextStep(p);
  const holder = p.holder;
  const mover = holder.kind === "driver" || holder.kind === "carrier" ? holder : p.assignee;
  const name = mover?.kind === "driver" ? drivers.find(d => d.id === mover.userId)?.name[lang] : undefined;
  const who = mover?.kind === "carrier" ? w.carrier[lang] :
    name ? translate(w.driver, lang, { name }) : w.unnamed[lang];
  switch (step) {
    case "confirm": return w.check[lang];
    case "assign_pickup": return w.noPickup[lang];
    case "pick_up": return translate(w.pickup, lang, { who });
    case "to_hub": return translate(w.toHub, lang, { who });
    case "assign_delivery": return (p.status === "returning" ? w.noReturn : w.noDelivery)[lang];
    case "start_delivery": {
      const phrase = holder.kind !== "hub" ? w.retry : p.status === "returning" ? w.hubReturn : w.hub;
      return translate(phrase, lang, { who });
    }
    case "deliver": return translate(w.deliver, lang, { who });
    case "hand_back": return translate(w.return, lang, { who });
    case "decide": {
      const where = holder.kind === "shop" ? w.atShop[lang] : holder.kind === "hub" ? w.atHub[lang]
        : holder.kind === "carrier" ? w.withCarrier[lang]
        : name ? translate(w.withDriver, lang, { name }) : w.withDriverUnknown[lang];
      return translate(p.hold ? w.held : p.status === "attempt_failed" ? w.failed : w.waiting, lang, { where });
    }
    case "none": return (p.status === "delivered" ? w.delivered : p.status === "returned" ? w.returned : w.cancelled)[lang];
  }
}

/** A road incident can flag a delay before the promised time has passed. */
export function parcelTime(p: Parcel, now: Date, late: boolean, lang: Lang) {
  const finished = p.deliveredAt ?? p.returnedTo?.at ?? p.history.findLast(e => e.type === "cancelled")?.at;
  if (finished) return [formatDay(finished, lang), formatTime(finished, lang)].join(words.listSeparator[lang]);
  const window = p.status === "returning" ? null : p.window;
  const today = window?.day === dayOf(now);
  if (late && window && windowEnd(window) < now.getTime()) {
    return translate(today ? w.overdue : w.overdueDay, lang, { day: formatDay(window.day, lang), time: window.to });
  }
  const due = !window ? words.windowPending[lang] : today
    ? translate(w.dueToday, lang, { time: lang === "ar" ? `\u2066${window.from}–${window.to}\u2069` : `${window.from}–${window.to}` })
    : translate(w.due, lang, { when: formatWindow(window, lang) });
  return late ? translate(w.delay, lang, { due }) : due;
}

export function lastDriverUpdate(p: Parcel, drivers: Drivers, now: Date, lang: Lang) {
  const today = dayOf(now);
  const event = p.history.findLast(e => e.update && dayOf(new Date(e.at)) === today);
  const name = drivers.find(d => d.id === event?.by)?.name[lang];
  if (!event?.update || !name) return null;
  return { label: translate(w.update, lang, { name }), update: event.update, at: event.at };
}

export function problemText(item: ExceptionItem, shop: string, drivers: Drivers,
  { state, lang, say }: { state: AppState; lang: Lang; say: (text: string) => string }) {
  const { parcel: p, issue, kind } = item;
  const reply = p.buyerReply;
  const attempt = p.attempts.at(-1);
  const dispatch = failureOwner.dispatch[lang];
  if (kind === "issue" && issue) {
    const fromShop = openedByShop(state, p, issue);
    const question = fromShop && issue.kind === "help";
    return {
      label: translate(question ? w.asked : w.reported, lang, { name: fromShop ? shop : dispatch }),
      detail: say(issue.note),
      actionLabel: question ? w.answer : w.closeClaim,
    };
  }
  if (kind === "reschedule" && reply.state === "reschedule_requested") {
    return { label: translate(w.buyerAsks, lang, { day: formatDay(reply.preferredDay, lang) }),
      detail: reply.note && say(reply.note) };
  }
  if (kind === "return_requested" && p.returnRequest) {
    return { label: translate(w.returnAsked, lang, { name: shop }), detail: say(p.returnRequest.reason) };
  }
  if (kind === "failed" && attempt) {
    const name = attempt.by === "carrier" ? w.carrier[lang] : drivers.find(d => d.id === attempt.by)?.name[lang] ?? s.driver[lang];
    const reason = failureReason[attempt.reason][lang];
    return { label: translate(w.reported, lang, { name }),
      detail: attempt.note ? [reason, say(attempt.note)].join(" · ") : reason };
  }
  if (kind === "hold" && p.hold) {
    const reason = holdReason[p.hold.reason][lang];
    if (p.hold.reason === "buyer_refused") {
      return { label: reason, detail: reply.state === "refused" ? say(reply.reason) : attempt?.note && say(attempt.note) };
    }
    const note = p.hold.note && say(p.hold.note);
    return { label: dispatch, detail: note && p.hold.reason !== "other" ? [reason, note].join(" · ") : note || reason };
  }
  // Timing and the named driver update already explain a delay.
  return null;
}

export function panelActionLabel(action: Action) {
  if (action === "assignParcels") return w.assign;
  if (action === "changeWindow") return w.changeTime;
}

const urgency: ExceptionItem["kind"][] = ["hold", "failed", "return_requested", "reschedule", "issue", "late"];

/** What is most in the way of this parcel: a stop or a hold, then a request, then lateness. */
export function firstTrouble(parcel: Parcel, exceptions: readonly ExceptionItem[]): ExceptionItem | undefined {
  return exceptions.filter(item => item.parcel.id === parcel.id)
    .sort((a, b) => urgency.indexOf(a.kind) - urgency.indexOf(b.kind))[0];
}

/** The one thing dispatch should do next for this parcel, or nothing when the
 * next move is the driver's. */
export function mainAction(parcel: Parcel, exceptions: readonly ExceptionItem[], available: readonly Action[],
  canResolve: boolean): { action: Action; item?: ExceptionItem } | null {
  const item = firstTrouble(parcel, exceptions);
  if (item) {
    if (item.kind === "reschedule" && available.includes("changeWindow")) return { action: "changeWindow", item };
    const { action } = problem(item);
    if (action === "resolveIssue" ? canResolve : available.includes(action)) return { action, item };
  }
  const next = available.find(a => a === "liftHold" || a === "confirmParcel" || a === "scheduleRetry")
    ?? (!parcel.assignee && available.includes("assignParcels") ? "assignParcels" : undefined);
  return next ? { action: next } : null;
}

/** What stands out about a place on the map. */
export function placeMarks(place: DayPlace, board: Pick<DayBoard, "late" | "unassigned" | "problems">) {
  const ids = new Set(place.parcels.map(p => p.id));
  const count = (list: readonly Parcel[]) => list.filter(p => ids.has(p.id)).length;
  return { stopped: count(board.problems), late: count(board.late), free: count(board.unassigned) };
}

export const oldAfterMinutes = 5;

/** How old the position on the map is. A simulated one keeps moving while the
 * driver has stops left, so it is always now. Any other fix ages from its time. */
export function positionAge(run: Pick<RunView, "position" | "left" | "timing">, now: Date) {
  const fix = run.position;
  if (!fix) return null;
  const moving = fix.source === "pretend" && run.left > 0 && run.timing !== "finished";
  const minutes = moving ? 0 : Math.max(0, Math.floor((now.getTime() - Date.parse(fix.at)) / 60_000));
  return { minutes, old: minutes >= oldAfterMinutes, simulated: fix.source === "pretend" };
}
