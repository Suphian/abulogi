import { active, shopOf } from "./access";
import { fail, required, type Handlers } from "./context";
import { mobile } from "./rules";
import type { Actor, AppState, ParcelDefaults, Shop } from "./types";
import { vehicleKinds } from "./vehicles";

type Town = ParcelDefaults["town"];
type Saved = Pick<Shop, "contactName" | "phone"> & { defaults: ParcelDefaults };

// Read the town from its area again, so one that was renamed or removed never comes back from an old setting.
function served(state: AppState, town: Town): Town {
  const area = state.areas.find(a => a.id === town?.areaId && a.active);
  const locality = area?.localities.find(l => l.en === town?.locality.en);
  return area && locality && { areaId: area.id, locality };
}

function ownShop(state: AppState, actor: Actor) {
  const user = active(state, actor);
  return user && shopOf(state, user);
}

/** For the settings page. A paused town stays here, so saving something else does not lose it. */
export function shopSettingsFor(state: AppState, actor: Actor): Saved | null {
  const shop = ownShop(state, actor);
  if (!shop) return null;
  const { contactName, phone, defaults } = shop;
  const town = served(state, defaults?.town);
  return { contactName, phone, defaults: { ...defaults, town } };
}

/**
 * What a new parcel starts with: the usual choices of the person's own shop. Anything missing keeps the
 * form's own default. A town that cannot be delivered to now is left out.
 */
export function parcelDefaultsFor(state: AppState, actor: Actor): ParcelDefaults {
  const { town, ...rest } = shopSettingsFor(state, actor)?.defaults ?? {};
  const paused = state.areas.some(a => a.id === town?.areaId && a.paused);
  return town && !paused ? { ...rest, town } : rest;
}

type Choices = Omit<Saved, "defaults"> & ParcelDefaults;
/** What the history keeps: only the choices that changed, with null for one that was not set. */
export type ShopChange = { [K in keyof Choices]?: Choices[K] | null };

function changes(before: Choices, after: Choices) {
  const keys = (["contactName", "phone", "size", "vehicles", "fragile", "payment", "town"] as const)
    .filter(key => JSON.stringify(before[key]) !== JSON.stringify(after[key]));
  const text = (saved: Choices) => JSON.stringify(Object.fromEntries(keys.map(key => [key, saved[key] ?? null])));
  return keys.length ? [text(before), text(after)] : null;
}

export const shopSettings = {
  // The command names no shop, and only these fields are ever read from it. Rates, payout details and
  // status stay with staff.
  saveShopSettings(ctx, { contactName, phone, defaults }) {
    const shop = shopOf(ctx.state, ctx.user) ?? fail("not_allowed");
    const { size, vehicles = [], fragile, payment, town } = defaults;
    if (size !== undefined && !["small", "medium", "large"].includes(size)) fail("missing_field", "size");
    if (payment !== undefined && !["prepaid", "on_delivery"].includes(payment)) fail("missing_field", "payment");
    if (vehicles.some(kind => !vehicleKinds.includes(kind))) fail("missing_field", "vehicles");
    const contact = {
      contactName: required(contactName, "contactName"),
      phone: mobile(phone) ?? fail("bad_phone", "phone"),
    };
    const usual: ParcelDefaults = {
      ...(size && { size }),
      ...(vehicles.length > 0 && { vehicles: vehicleKinds.filter(kind => vehicles.includes(kind)) }),
      ...(fragile && { fragile: true }), ...(payment && { payment }),
      ...(town && { town: served(ctx.state, town) ?? fail("area_unavailable", "town") }),
    };
    const changed = changes({ contactName: shop.contactName, phone: shop.phone, ...shop.defaults }, { ...contact, ...usual });
    if (!changed) {
      ctx.ignored = true;
      return;
    }
    ctx.audit("shop", shop.id, ...changed);
    Object.assign(shop, contact, { defaults: usual });
  },
} satisfies Partial<Handlers>;
