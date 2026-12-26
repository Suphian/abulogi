import { sorts, statuses, views, type ParcelFilters } from "@/domain/parcelViews";

export const batch = 60;
export const clear = { view: null, q: null, area: null, shop: null, courier: null, status: null };

export function readFilters(params: Pick<URLSearchParams, "get">) {
  // Keep links made with the original status chips working.
  const chip = params.get("chip");
  const status = params.get("status") ?? (chip === "road" ? "out_for_delivery" : chip);
  const filters: ParcelFilters = {
    view: views.find(v => v === params.get("view")),
    sort: sorts.find(s => s === params.get("sort")) ?? "newest",
    status: statuses.find(s => s === status),
    q: params.get("q") ?? "",
    area: params.get("area") || undefined,
    shop: params.get("shop") || undefined,
    courier: params.get("courier") || undefined,
  };
  const limit = Number(params.get("limit"));
  return { filters, limit: Number.isSafeInteger(limit) && limit >= batch ? limit : batch };
}
