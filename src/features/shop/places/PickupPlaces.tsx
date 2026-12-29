"use client";

import { Fragment, useState } from "react";
import { ConfirmDialog } from "@/components";
import { PlacePhoto } from "@/components/PickupPlace";
import { useRun } from "@/data";
import type { PickupPlace } from "@/domain";
import { pickupPlacesFor } from "@/domain/pickups";
import { useLang } from "@/i18n";
import { Button, Divider, Menu, Row, Stack, Tag, Text } from "@/ui";
import { Icon } from "@/ui/icons";
import { useShop } from "../shop";
import { EditPlaceButton, PlaceDialog } from "./PlaceDialog";
import { placesWords as w } from "./strings";

/** The signed-in merchant's pickup locations: see, add, edit, choose the default and remove.
 * It takes no props, so it can stand on any of the shop's pages. */
export function PickupPlaces() {
  const { state, actor, allowed } = useShop();
  const { t, say } = useLang();
  const run = useRun();
  const [editing, setEditing] = useState<PickupPlace | "new">();
  const [removing, setRemoving] = useState<PickupPlace>();
  const places = pickupPlacesFor(state, actor);
  if (!allowed("savePickupPlace")) return null;
  return (
    <Stack>
      {places.map((place, i) => {
        const { id, name, locality, landmark, at, photoId } = place;
        return (
          <Fragment key={id}>
            {i > 0 && <Divider />}
            <div className="flex items-center gap-3">
              {photoId && <PlacePhoto place={place} picture={{ id: photoId }} />}
              <Stack gap={1} className="min-w-0 flex-1">
                <Row gap={2}>
                  <Text strong><bdi>{t(name)}</bdi></Text>
                  {i === 0 && places.length > 1 && <Tag>{t(w.default)}</Tag>}
                </Row>
                <Text size="small">
                  {locality && <bdi>{t(locality)}</bdi>}{locality && landmark && " · "}{landmark && <bdi>{say(landmark)}</bdi>}
                </Text>
                {!at && <Text size="small" tone="muted">{t(w.noPin)}</Text>}
              </Stack>
              <div className="flex items-center">
                <EditPlaceButton place={place} onEdit={setEditing} />
                {places.length > 1 && <Menu label={t(w.options, { name: t(name) })} trigger={<Icon name="more" />} items={[
                  ...(i > 0 ? [{ key: "default", title: t(w.makeDefault),
                    onChoose: () => { run({ type: "setDefaultPickupPlace", placeId: id }, { success: w.defaultSaved }); } }] : []),
                  { key: "remove", title: t(w.remove), danger: true, onChoose: () => setRemoving(place) },
                ]} />}
              </div>
            </div>
          </Fragment>
        );
      })}
      <Button variant="secondary" icon={<Icon name="add" />} onClick={() => setEditing("new")}>{t(w.add)}</Button>
      {editing && <PlaceDialog place={editing === "new" ? undefined : editing} onClose={() => setEditing(undefined)} />}
      {removing && <ConfirmDialog open danger title={t(w.removeTitle, { name: t(removing.name) })} confirmLabel={t(w.remove)}
        onClose={() => setRemoving(undefined)} onConfirm={() => {
          run({ type: "removePickupPlace", placeId: removing.id }, { success: w.removed });
          setRemoving(undefined);
        }}>
        <Text>{t(w.removeNote)}</Text>
      </ConfirmDialog>}
    </Stack>
  );
}
