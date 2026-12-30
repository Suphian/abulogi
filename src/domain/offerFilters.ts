import type { DriverOffer } from "./api";
import { dayOf, parseShekels, windowEnd } from "./rules";

export const sortOptions = ["recommended", "highestPay", "nearest", "shortest", "earliest", "dueFirst"] as const;
export type OfferSort = typeof sortOptions[number];

export function sortOffers(offers: DriverOffer[], order: OfferSort, now: Date) {
  if (order === "recommended") return offers;
  const score = (offer: DriverOffer) => {
    switch (order) {
      case "highestPay": return -offer.payAgorot;
      case "nearest": return offer.pickupKm ?? Infinity;
      case "shortest": return offer.addedKm;
      case "earliest": return Math.max(+now, offer.pickupAt ? Date.parse(offer.pickupAt) : 0);
      case "dueFirst": return Math.min(...(offer.deliveryWindows ?? []).map(windowEnd));
    }
  };
  return offers.map(offer => ({ offer, rank: score(offer) }))
    .sort((a, b) => a.rank - b.rank).map(row => row.offer);
}

export const emptyFilters = {
  pay: "", pickup: "", route: "", from: "", to: "", timing: "", day: "", date: "",
};
export type OfferFilters = typeof emptyFilters;

export function matchesOffer(o: DriverOffer, f: OfferFilters, now: Date) {
  if (f.pay && o.payAgorot < (parseShekels(f.pay) ?? Infinity)) return false;
  if (f.pickup && (o.pickupKm == null || o.pickupKm > Number(f.pickup))) return false;
  if (f.route && o.addedKm > Number(f.route)) return false;
  if (f.from && !o.pickups.some(p => p.town.en === f.from)) return false;
  if (f.to && !o.dropoffs.some(p => p.town.en === f.to)) return false;
  const scheduled = !!o.pickupAt && Date.parse(o.pickupAt) > +now;
  if (f.timing && scheduled !== (f.timing === "scheduled")) return false;
  if (!f.day || (f.day === "date" && !f.date)) return true;
  const today = Date.parse(dayOf(now));
  return o.deliveryWindows?.some(({ day }) => {
    const offset = (Date.parse(day) - today) / 86400000;
    if (f.day === "week") return offset >= 0 && offset <= 7;
    if (f.day === "date") return day === f.date;
    return offset === (f.day === "today" ? 0 : 1);
  }) ?? false;
}
