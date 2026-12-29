"use client";

import { useState } from "react";
import { isEditable, type Parcel, type PickupPlace, type Text2 } from "@/domain";
import { useLang } from "@/i18n";
import { Dialog, Row, type FactsProps } from "@/ui";
import { StreetViewLink } from "./links";
import { PictureView } from "./PackagePhoto";
import { placeWords as w } from "./PickupPlace/strings";

type Language = Pick<ReturnType<typeof useLang>, "t" | "say">;

/** "Warehouse · Halhul". The name comes first, so two in one town are easy to tell apart. */
export function placeLine({ name, locality }: Pick<PickupPlace, "name" | "locality">, t: Language["t"]) {
  return [name, locality].flatMap(part => part ? [t(part)] : []).join(" · ");
}

/** "Warehouse · Halhul · Green gate", on one line. */
export function placeText(place: PickupPlace, { t, say }: Language) {
  return [placeLine(place, t), say(place.landmark)].filter(Boolean).join(" · ");
}

/** What the place is to this parcel right now. */
export function placeLabel(parcel: Parcel) {
  return isEditable(parcel) ? w.from : parcel.status === "returning" ? w.returnTo : w.place;
}

/** The same rows for dispatch and the driver. */
export function placeFacts(place: PickupPlace, { t, say }: Language, label: Text2): FactsProps["items"] {
  return [
    { key: "place", label: t(label), value: <bdi>{placeLine(place, t)}</bdi> },
    ...(place.landmark ? [{ key: "door", label: t(w.landmark), value: <bdi>{say(place.landmark)}</bdi> }] : []),
  ];
}

/** For MapLink. Without a pin, Google searches for the town and the landmark. */
export function placeMap({ at, locality, landmark }: PickupPlace, { t, say }: Language) {
  return { pin: at, place: [locality ? t(locality) : "", say(landmark)].filter(Boolean).join(" ") };
}

/** blob: a picture that is chosen but not saved yet. */
export function PlacePhoto({ place, picture }: {
  place: Pick<PickupPlace, "name" | "locality">; picture: { id: string; blob?: Blob };
}) {
  const { t } = useLang();
  const [open, setOpen] = useState(false);
  const contents = t(place.name);
  return (
    <>
      <PictureView key={picture.id} picture={picture} contents={contents} enlarge={w.enlarge} onOpen={() => setOpen(true)} />
      {open && (
        <Dialog open title={placeLine(place, t)} closeLabel={t(w.close)} onClose={() => setOpen(false)}>
          <PictureView picture={picture} contents={t(w.photo, { contents })} />
        </Dialog>
      )}
    </>
  );
}

/** What the place looks like: the shop's photo, and Google's street pictures around the pin. */
export function PlaceLook({ place }: { place: PickupPlace }) {
  if (!place.photoId && !place.at) return null;
  return (
    <Row gap={2}>
      {place.photoId && <PlacePhoto place={place} picture={{ id: place.photoId }} />}
      {place.at && <StreetViewLink pin={place.at} />}
    </Row>
  );
}
