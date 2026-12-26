import { parcelsFor, searchParcels } from "@/domain";
import { sayText } from "@/domain/demoText";
import { normalized } from "@/domain/rules";

// Keep the domain's ID, invoice and phone matches. Only search additional
// spellings on the fields the reader is allowed to see, in the original order.
export const searchLocalizedParcels: typeof searchParcels = (state, actor, query) => {
  const results = searchParcels(state, actor, query);
  const term = normalized(query);
  if (!term || !/\p{L}/u.test(term)) return results;
  const ids = new Set(results.map(parcel => parcel.id));
  return parcelsFor(state, actor).filter(p => ids.has(p.id) ||
    [p.buyer.name, p.contents, p.buyer.landmark, p.buyer.locality.en, p.buyer.locality.ar].some(value =>
      normalized(sayText(value, "en")).includes(term) || normalized(sayText(value, "ar")).includes(term),
    ));
};
