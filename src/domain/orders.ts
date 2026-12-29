import { active, can, shopOf } from "./access";
import { Context, fail, required, RuleError, type Handlers } from "./context";
import { dayOf, isDay, isTime, timeOf, windowEnd } from "./rules";
import { shop } from "./shop";
import type { Actor, AppState, DomainError, ParcelDraft } from "./types";

export const maxOrders = 200;

// Excel stores dates as local day numbers. Resolve wall times in Hebron even
// when the shop opens its workbook in a browser with another time zone.
export function importedPickup(input?: string) {
  let value = input?.trim();
  if (!value) return undefined;
  if (/^\d{5}(?:\.\d+)?$/.test(value)) {
    const seconds = Math.round(Number(value) * 86400);
    value = new Date(Date.UTC(1899, 11, 30) + seconds * 1000).toISOString().slice(0, 19);
  }
  const parts = /^(\d{4}-\d\d-\d\d)[T ](\d\d:\d\d)(:[0-5]\d(?:\.\d{1,3})?)?(Z|[+-]\d\d:\d\d)?$/.exec(value);
  if (!parts) return null;
  const [, day, time, seconds, zone] = parts;
  if (!isDay(day) || !isTime(time)) return null;
  if (zone) {
    const instant = Date.parse(day + "T" + time + (seconds ?? "") + zone);
    return Number.isFinite(instant) ? new Date(instant).toISOString() : null;
  }
  const date = new Date(windowEnd({ day, from: time, to: time }) + Number(seconds?.slice(1) ?? 0) * 1000);
  return dayOf(date) === day && timeOf(date) === time ? date.toISOString() : null;
}

// A stable shop reference makes uploading the same sheet twice safe. Use the
// single order writer so fees, invoice checks and phone rules stay identical.
function addOrder(ctx: Context, draft: ParcelDraft) {
  required(draft.invoiceNumber, "invoiceNumber");
  const area = ctx.state.areas.find(a => a.id === draft.buyer.areaId);
  if (!area?.localities.some(l => l.en === draft.buyer.locality.en && l.ar === draft.buyer.locality.ar)) {
    fail("area_unavailable", "locality");
  }
  const pickupAt = importedPickup(draft.pickupAt);
  if (pickupAt === null) fail("bad_pickup_time", "pickupAt");
  shop.createParcel(ctx, { type: "createParcel", submitKey: ctx.env.newId(), draft: { ...draft, pickupAt } });
  if (ctx.ignored) fail("duplicate_invoice", "invoiceNumber");
}

export const importOrders: Handlers["importOrders"] = (ctx, { rows }) => {
  if (!rows.length || rows.length > maxOrders) fail("missing_field", "rows");
  const shopId = shopOf(ctx.state, ctx.user)?.id ?? fail("not_allowed");
  for (const row of rows) addOrder(ctx, row);
  ctx.audit("shop", shopId, undefined, Array.from(ctx.changed, p => p.id).join(", "));
};

export function previewOrders(state: AppState, actor: Actor, rows: ParcelDraft[], now: Date): (DomainError | null)[] {
  const user = active(state, actor);
  if (!user || !can(state, actor, "importOrders")) return rows.map(() => ({ code: "not_allowed" }));
  if (rows.length > maxOrders) return rows.map(() => ({ code: "missing_field", field: "rows" }));
  let sequence = 0;
  const preview = structuredClone(state);
  const ctx = new Context(preview, user, "importOrders", { now: () => now, newId: () => "preview-" + ++sequence });
  return rows.map(draft => {
    try {
      addOrder(ctx, draft);
      return null;
    } catch (error) {
      if (error instanceof RuleError) return error.detail;
      throw error;
    }
  });
}
