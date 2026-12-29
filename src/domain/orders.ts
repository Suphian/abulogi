import { active, can, shopOf } from "./access";
import { Context, fail, required, RuleError, type Handlers } from "./context";
import { shop } from "./shop";
import type { Actor, AppState, DomainError, ParcelDraft } from "./types";

export const maxOrders = 200;

// A stable shop reference makes uploading the same sheet twice safe. Use the
// single order writer so fees, stock, invoice checks and phone rules stay identical.
function addOrder(ctx: Context, draft: ParcelDraft) {
  required(draft.invoiceNumber, "invoiceNumber");
  const area = ctx.state.areas.find(a => a.id === draft.buyer.areaId);
  if (!area?.localities.some(l => l.en === draft.buyer.locality.en && l.ar === draft.buyer.locality.ar)) {
    fail("area_unavailable", "locality");
  }
  shop.createParcel(ctx, { type: "createParcel", submitKey: ctx.env.newId(), draft });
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
