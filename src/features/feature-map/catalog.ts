import { navigation } from "@/components/navigation";
import { buyerView, can, parcelFor, type AppState, type Lang, type Text2 } from "@/domain";
import { conversationsFor } from "@/domain/conversations";
import { features, type Feature, type Status } from "./features";
import { areas, questions, statuses, words } from "./strings";

export type Question = (typeof questions)[number];
export type Item = Question | Feature;

export function discussion(item: Item, lang: Lang) {
  const title = `[${item.id}] ${item.name[lang]}`;
  const status = "status" in item ? statuses[item.status][lang] : words.questions[lang];
  const note = "choice" in item ? item.choice : item.note;
  const body = [
    title, status, note?.[lang], ...[words.keep, words.change, words.later].map(prompt => prompt[lang] + "\n"),
  ].filter(Boolean).join("\n\n");
  const query = new URLSearchParams({ title, body });
  return "https://github.com/Suphian/abulogi/issues/new?" + query;
}

function normalize(s: string) {
  return s.toLowerCase().replace(/[أإآ]/g, "ا").replace(/[\u064b-\u065f]/g, "");
}

const itemIds = new Set([...features, ...questions].map(item => item.id));

export function filterCatalog(query: string, area: string, status: string) {
  const search = normalize(query).trim();
  const exactId = itemIds.has(search);
  const terms = search.split(/\s+/);
  function matches(id: string, ...text: (Text2 | undefined)[]) {
    if (exactId) return id === search;
    const haystack = normalize([id, ...text.flatMap(pair => pair ? [pair.en, pair.ar] : [])].join(" "));
    return terms.every(term => haystack.includes(term));
  }
  const counts: Record<Status | "all", number> = { all: 0, works: 0, simulated: 0, later: 0 };
  const rows = features.filter(row => {
    if (area !== "all" && row.area !== area) return false;
    if (!matches(row.id, row.name, row.note, areas[row.area], statuses[row.status])) return false;
    counts.all++;
    counts[row.status]++;
    return status === "all" || row.status === status;
  });
  const decisions = area === "all" && status === "all"
    ? questions.filter(q => matches(q.id, q.name, q.choice)) : [];
  return { rows, decisions, counts };
}

export function destination(state: AppState, item: Feature) {
  const { route, person, parcelId } = item;
  const user = state.users.find(u => u.id === person && u.status === "active");
  if (!user) return null;
  const actor = { kind: "user", userId: person } as const;
  if (parcelId) {
    const token = parcelFor(state, actor, parcelId)?.buyerToken;
    if (!token || !buyerView(state, token)) return null;
    return "/b/" + encodeURIComponent(token);
  }
  const [path] = route.split("?");
  if (item.template) {
    const query = new URLSearchParams(route.split("?")[1]);
    const recipient = query.get("to");
    const message = conversationsFor(state, actor).flatMap(t => t.entries)
      .find(e => e.type === "message" && e.message.template === item.template && (!recipient || e.message.to.kind === recipient));
    if (message) query.set("message", message.id);
    return path + "?" + query;
  }
  if (path === "/sign-in" || path === "/messages") return route;
  if (!navigation(path, user.roles, command => can(state, actor, command)).permitted) return null;
  const id = route.match(/ABU-\d+/)?.[0];
  if (id && !parcelFor(state, actor, id)) return null;
  return route;
}
