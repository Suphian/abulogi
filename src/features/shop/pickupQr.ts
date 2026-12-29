import { shipmentPath } from "./shop";

/** Preserve the merchant's selection order and show one parcel at a time. */
export function pickupQrPath(ids: readonly string[]) {
  const [first, ...rest] = new Set(ids);
  if (!first) return "/shop/shipments";
  const path = shipmentPath(first) + "/label";
  return rest.length ? path + "?" + new URLSearchParams({ ids: [first, ...rest].join(",") }) : path;
}
