import { dayOf, type AppState, type DayBoard, type DayPlace, type ExceptionItem, type Lang, type Parcel,
  type RunView, type Text2, type User } from "@/domain";
import { openedByShop } from "@/domain/access";
import { failureOwner, failureReason, formatDay, formatTime, formatWindow, holdReason, issueTopic, parcelStatus,
  translate } from "@/i18n";
import { words } from "@/components/strings";
import { problem } from "./ExceptionsScreen";
import type { Action } from "./ParcelActions";
import { panelWords as w, s } from "./strings";

type Drivers = readonly Pick<User, "id" | "name">[];

/** The last handoff determines custody, even if another driver has been assigned. */
export function holderName(p: Parcel, shop: string, drivers: Drivers, settings: AppState["settings"], lang: Lang) {
  const holder = p.holder;
  switch (holder.kind) {
    case "driver": {
      const name = drivers.find(d => d.id === holder.userId)?.name[lang];
      return name ? translate(w.driver, lang, { name }) : s.driver[lang];
    }
    case "carrier": return translate(w.carrier, lang, { name: settings.carrierName[lang] });
    case "hub": return settings.hub.name[lang];
    case "buyer": return s.buyer[lang];
    case "shop": return shop ? translate(w.shop, lang, { name: shop }) : s.shop[lang];
  }
}

export function parcelTime(p: Parcel, now: Date, lang: Lang) {
  const today = dayOf(now);
  if (p.deliveredAt) {
    const day = dayOf(new Date(p.deliveredAt)) === today ? s.today[lang] : formatDay(p.deliveredAt, lang);
    return [day, formatTime(p.deliveredAt, lang)].join(words.listSeparator[lang]);
  }
  if (["returning", "returned", "cancelled"].includes(p.status)) return w.none[lang];
  if (!p.window) return w.notSet[lang];
  if (p.window.day !== today) return formatWindow(p.window, lang);
  const range = p.window.from + "–" + p.window.to;
  return [s.today[lang], lang === "ar" ? `\u2066${range}\u2069` : range].join(words.listSeparator[lang]);
}

export function lastDriverUpdate(p: Parcel, now: Date) {
  const today = dayOf(now);
  return p.history.findLast(e => e.update && dayOf(new Date(e.at)) === today);
}

/** Keep the facts tied to the same request as the action button. */
export function actionFacts(p: Parcel, action: Action, item: ExceptionItem | undefined, shop: string, drivers: Drivers,
  { state, lang, say }: { state: AppState; lang: Lang; say: (text: string) => string }) {
  const row = (label: Text2, value?: string) => ({ key: label.en, label: label[lang], value: value || w.none[lang] });
  const { buyerReply: reply, hold } = p;
  const issue = item?.issue;
  const attempt = p.attempts.at(-1);
  if (issue) {
    const sender = issue.openedBy === "buyer" ? say(p.buyer.name) : openedByShop(state, p, issue) ? shop : failureOwner.dispatch[lang];
    const message = row(w.message, say(issue.note));
    return issue.kind === "help" ? [row(w.question, sender), message]
      : [row(w.claim, sender), row(w.problem, issueTopic[issue.topic][lang]), message];
  }
  if (item?.kind === "reschedule" && reply.state === "reschedule_requested") {
    return [row(w.requester, say(p.buyer.name)), row(w.newDay, formatDay(reply.preferredDay, lang)),
      row(w.message, reply.note && say(reply.note))];
  }
  if (item?.kind === "return_requested" && p.returnRequest) {
    return [row(w.problem, s.returnRequested[lang]), row(w.requester, shop), row(s.reason, say(p.returnRequest.reason))];
  }
  if (item?.kind === "failed" && attempt) {
    const name = attempt.by === "carrier" ? state.settings.carrierName[lang]
      : drivers.find(d => d.id === attempt.by)?.name[lang] ?? s.driver[lang];
    return [row(w.problem, parcelStatus.attempt_failed[lang]), row(s.reason, failureReason[attempt.reason][lang]),
      row(w.reporter, name), row(s.note, attempt.note && say(attempt.note))];
  }
  if (hold && action === "liftHold") {
    const refusal = hold.reason === "buyer_refused";
    const note = refusal ? reply.state === "refused" ? reply.reason : attempt?.note : hold.note;
    return [row(w.problem, holdReason[hold.reason][lang]), row(refusal ? s.reason : s.note, note && say(note))];
  }
  if (action === "confirmParcel") return [row(w.order, s.submitted[lang])];
  if (action === "assignParcels") return [row(w.problem, s.noDriver[lang])];
  return [row(w.problem, w.delay[lang])];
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
