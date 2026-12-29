import {
  auditFor, can, dayOf, issuesFor, parcelsFor, payoutsFor, shopsFor, usersFor,
  type Actor, type AppState, type AuditEntry, type Lang,
} from "@/domain";
import { sayText } from "@/domain/demoText";
import { phoneMatches } from "@/domain/phone";
import { csv, matches } from "@/features/office/helpers";
import { w } from "@/features/office/strings";
import { buyerUrl, parcelLink, shopUrl } from "@/features/people/links";
import { failureOwner, role, translate } from "@/i18n";
import { describeChange, isolate } from "./changes";
import { kinds, sentences, words } from "./strings";

const userLink = (id: string) => "/office/users?user=" + encodeURIComponent(id);
const plain = (value: string) => value.replace(/[\u2066\u2069]/g, "");
const isolated = (value: string) => value.match(/\u2066.*?\u2069/g) ?? [];

export function historyRows(state: AppState, actor: Actor | null, lang: Lang) {
  const entries = actor && auditFor(state, actor);
  if (!actor || !entries?.length) return [];
  const dispatch = can(state, actor, "assignParcels");
  const users = new Map(usersFor(state, actor).map(u => [u.id,
    u.name[lang] + " (" + u.roles.map(key => role[key][lang]).join(" · ") + ")"]));
  const shops = new Map(shopsFor(state, actor).map(s => [s.id, s.name[lang]]));
  const scopes = new Map(shops);
  for (const area of state.areas) scopes.set(area.id, area.name[lang]);
  const issues = new Map(issuesFor(state, actor).map(i => [i.id, i.parcelId]));
  const payouts = new Map(payoutsFor(state, actor).map(p => [p.id, p.shopId]));
  const buyers = new Map(parcelsFor(state, actor).map(p => [p.id, sayText(p.buyer.name, lang)]));

  function subject({ kind, id }: AuditEntry["subject"]) {
    const param = encodeURIComponent(id);
    switch (kind) {
      case "user": return { name: users.get(id), href: userLink(id) };
      case "shop": return { name: shops.get(id), href: shopUrl(id) };
      case "area": return { name: scopes.get(id), href: "/office/rates?area=" + param };
      case "issue": case "parcel": {
        const parcelId = kind === "issue" ? issues.get(id) : id;
        return parcelId ? { name: isolate(parcelId), href: parcelLink(parcelId, dispatch) } : {};
      }
      case "payout": return { name: shops.get(payouts.get(id) ?? ""), href: "/office/money?payout=" + param };
      case "remittance": return { name: w.handover[lang], href: "/office/money?handover=" + param };
      case "settings": return { name: w.service[lang], href: "/office/rates?view=service" };
    }
  }

  // Older saves may include actions that have since been retired.
  return entries.filter(entry => Object.hasOwn(sentences, entry.action)).reverse().sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).map(entry => {
    const { id, action, at, by } = entry;
    const { kind, id: target } = entry.subject;
    const personId = by === "buyer" ? "buyer-" + target : by;
    const who = by === "buyer" ? [failureOwner.buyer[lang], buyers.get(target)].filter(Boolean).join(" ")
      : users.get(by) ?? words.unknown[lang];
    const personHref = by === "buyer" ? buyerUrl(target) : users.has(by) ? userLink(by) : undefined;
    const { name, href } = subject(entry.subject);
    const sentence = translate(sentences[action], lang, { who, what: name ?? words.unknown[lang] });
    const before = describeChange(action, entry.before, lang, scopes);
    const after = describeChange(action, entry.after, lang, scopes);
    return { id, at, day: dayOf(new Date(at)), personId, who, personHref, kind, sentence,
      href, name, before, after, changed: before !== after };
  });
}

type HistoryRow = ReturnType<typeof historyRows>[number];

export function filterRows(rows: HistoryRow[], person: string, kind: string, query: string, lang: Lang) {
  return rows.filter(r => (!person || r.personId === person) && (!kind || r.kind === kind) &&
    (matches(query, plain(r.sentence), r.day, kinds[r.kind][lang], plain(r.before), plain(r.after)) ||
      phoneMatches(query, ...isolated(r.before), ...isolated(r.after))));
}

export function historyCsv(rows: HistoryRow[], lang: Lang) {
  return csv([
    [w.date, words.person, w.kind, words.change, words.before, words.after].map(label => label[lang]),
    ...rows.map(r => [r.at, r.who, kinds[r.kind][lang], plain(r.sentence), plain(r.before), plain(r.after)]),
  ]);
}
