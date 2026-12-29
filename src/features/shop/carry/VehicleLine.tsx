"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import type { ParcelSize, VehicleKind } from "@/domain";
import { allowedVehicles, vehicleKinds, vehiclesForBox } from "@/domain/vehicles";
import { carryWords, useLang, vehicleKind, vehicleList } from "@/i18n";
import { Button, Checkbox, ChoiceLine, Dialog } from "@/ui";
import { words } from "./strings";

type Props = {
  /** What the shop picked. Empty means any vehicle that can take the box. */
  value: readonly VehicleKind[];
  size: ParcelSize;
  heavy: boolean;
  onChange(kinds: VehicleKind[]): void;
};

/** One line that says who may carry the parcel, and opens the choices. */
export function VehicleLine({ value, size, heavy, onChange }: Props) {
  const { t, lang } = useLang();
  const [open, setOpen] = useState(false);
  const box = vehiclesForBox(size, heavy);
  const chosen = box.filter(kind => value.includes(kind));

  function name(choice?: readonly VehicleKind[]) {
    const kinds = allowedVehicles(choice, size, heavy);
    return kinds ? vehicleList(kinds, lang) : t(words.any);
  }

  function toggle(kind: VehicleKind) {
    onChange(vehicleKinds.filter(k => chosen.includes(k) !== (k === kind)));
  }

  return (
    <>
      <ChoiceLine label={t(carryWords.vehicle)} value={name(value)} onClick={() => setOpen(true)} />
      {open && createPortal(
        <Dialog open title={t(carryWords.vehicle)} closeLabel={t(words.close)} onClose={() => setOpen(false)}
          footer={<Button onClick={() => setOpen(false)}>{t(words.done)}</Button>}>
          <Checkbox label={name()} checked={!chosen.length} onChange={() => onChange([])} />
          {vehicleKinds.map(kind => (
            <Checkbox key={kind} label={t(vehicleKind[kind])} checked={chosen.includes(kind)}
              disabled={!box.includes(kind)} onChange={() => toggle(kind)} />
          ))}
        </Dialog>, document.body,
      )}
    </>
  );
}
