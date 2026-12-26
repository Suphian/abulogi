export const shopUrl = (id: string) => "/office/shops/" + encodeURIComponent(id);
export const buyerUrl = (parcelId: string) => "/dispatch/buyers/" + encodeURIComponent(parcelId);

// Office staff already have a scoped parcel panel in Money.
export function parcelLink(id: string, dispatch: boolean) {
  return (dispatch ? "/dispatch/parcels/" : "/office/money?parcel=") + encodeURIComponent(id);
}
