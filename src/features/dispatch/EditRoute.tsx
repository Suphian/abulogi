"use client";

import { useState } from "react";
import { useParcelOptions } from "@/components";
import type { RunView } from "@/domain";
import { placeTitle } from "@/domain/pickups";
import { useLang } from "@/i18n";
import { Button, Dialog, GroupedList, Ltr, Row, Stack } from "@/ui";
import { driverKey, move } from "./model";
import { dispatchLine, Failure, useSave } from "./shared";
import { s } from "./strings";

function MoveButtons({ index, count, onMove }: { index: number; count: number; onMove(delta: number): void }) {
  const { t } = useLang();
  return (
    <Row gap={1}>
      <Button variant="quiet" disabled={index === 0} onClick={() => onMove(-1)}>{t(s.moveUp)}</Button>
      <Button variant="quiet" disabled={index === count - 1} onClick={() => onMove(1)}>{t(s.moveDown)}</Button>
    </Row>
  );
}

export function EditRoute({ run, onClose }: { run: RunView; onClose(): void }) {
  const { t } = useLang();
  const options = useParcelOptions();
  const { save, error } = useSave(onClose);
  const [pickups, setPickups] = useState(run.pickups);
  const [stops, setStops] = useState(() => [...run.deliveries, ...run.returns]
    .sort((a, b) => (a.stopOrder ?? 0) - (b.stopOrder ?? 0)));
  return (
    <Dialog open title={t(s.editRoute)} onClose={onClose} closeLabel={t(s.close)}
      footer={<Button full onClick={() => save({ type: "reorderStops", driverId: driverKey(run.who),
        parcelIds: [...pickups.flatMap(p => p.parcels), ...stops].map(p => p.id) })}>{t(s.saveRoute)}</Button>}>
      <Stack>
        <Failure error={error} />
        {pickups.length > 1 && <GroupedList label={t(s.pickups)} groups={pickups.map(({ shop, place, parcels }, index) => ({
          key: parcels[0].id, title: t(placeTitle(shop, place)), count: parcels.length, startsClosed: true,
          action: <MoveButtons index={index} count={pickups.length} onMove={delta => setPickups(move(pickups, index, delta))} />,
          lines: parcels.map(p => dispatchLine(p, options)),
        }))} />}
        {stops.length > 1 && <GroupedList label={t(s.run)} groups={[{
          key: "stops", title: t(s.run), count: stops.length,
          lines: stops.map((p, index) => ({
            ...dispatchLine(p, options), title: <Ltr>{p.id}</Ltr>, end: undefined, endNote: undefined,
            action: <MoveButtons index={index} count={stops.length} onMove={delta => setStops(move(stops, index, delta))} />,
          })),
        }]} />}
      </Stack>
    </Dialog>
  );
}
