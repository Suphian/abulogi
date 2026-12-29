"use client";

import { useActor, useAppState } from "@/data";
import { driverChatsFor } from "@/domain/driverChat";
import { useLang, vehicleKind } from "@/i18n";
import { Avatar, Ltr, VehicleArt } from "@/ui";
import { ContactCard } from "@/ui/contact";
import { ContactActions, useContactName } from "./ContactActions";
import { DeliveryLocation } from "./DeliveryLocation";
import { words } from "./strings";

/** The recipient's way to the driver holding their parcel. Shows nothing when there is none. */
export function DriverCard() {
  const { t } = useLang();
  const name = useContactName();
  const chat = driverChatsFor(useAppState(), useActor()).find(c => c.kind === "driver");
  if (!chat) return null;
  const { vehicle } = chat;
  const ride = vehicle && (vehicle.name ?? t(vehicleKind[vehicle.kind]));
  return (
    <ContactCard id="driver" label={t(words.driver)} name={<bdi>{name(chat)}</bdi>}
      art={vehicle && ride ? <VehicleArt kind={vehicle.kind} label={ride} /> : <Avatar size="large" name={name(chat)} />}
      detail={ride && <><bdi>{ride}</bdi>{vehicle.plate && <> · <Ltr>{vehicle.plate}</Ltr></>}</>}>
      <ContactActions key={chat.key} chat={chat} className="grid flex-1 basis-52 grid-flow-col auto-cols-fr gap-2" />
      {chat.location && <DeliveryLocation key={chat.key + "-delivery"} chat={chat} />}
    </ContactCard>
  );
}
