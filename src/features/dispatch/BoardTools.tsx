"use client";

import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { parcelGroups } from "@/components";
import { shopsFor, type DayBoard, type Parcel } from "@/domain";
import { useLang } from "@/i18n";
import {
  Button, Checkbox, Dialog, EmptyAvatar, EmptyState, Field, IconButton, Progress, Row, Select, Stack, Text, TextArea,
} from "@/ui";
import { driverKey } from "./model";
import { Failure, useDispatch, useSave } from "./shared";
import { s } from "./strings";

export function EmptyAssignment({ parcel, onClick }: { parcel: Parcel; onClick(): void }) {
  const { t } = useLang();
  return <IconButton label={t(s.assignOne, { id: parcel.id })} onClick={onClick}
    icon={<EmptyAvatar label={t(s.noDriver)} />} />;
}

export const clearFilters = { area: null, shop: null, courier: null, chip: null, hide: null };

export function BoardFilter({ board, chip, options, onClose, onApply }: {
  chip: string; options: { value: string; label: string }[];
  board: DayBoard; onClose(): void; onApply(filters: Record<string, string | null>): void;
}) {
  const { t, state, actor } = useDispatch();
  const params = useSearchParams();
  const groups = parcelGroups(board);
  const hidden = params.get("hide")?.split(",") ?? [];
  const all = { value: "", label: t(s.all) };
  const filters = [
    { key: "area", label: s.area, options: board.areas.map(({ area }) => ({ value: area.id, label: t(area.name) })) },
    { key: "shop", label: s.shop, options: shopsFor(state, actor).map(shop => ({ value: shop.id, label: t(shop.name) })) },
    { key: "courier", label: s.driver, options: board.runs.map(({ who }) => ({
      value: driverKey(who), label: who.kind === "driver" ? t(who.user.name) : t(state.settings.carrierName),
    })) },
  ];
  return (
    <Dialog open title={t(s.filter)} closeLabel={t(s.close)} onClose={onClose}>
      <form onSubmit={e => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        const visible = data.getAll("group");
        onApply({
          ...Object.fromEntries(filters.map(({ key }) => [key, String(data.get(key) ?? "")])),
          chip: String(data.get("chip")),
          hide: groups.map(g => g.key).filter(key => !visible.includes(key)).join(","),
        });
        onClose();
      }}>
        <Stack>
          <Field label={t(s.parcels)}>
            <Select name="chip" defaultValue={chip} options={options} />
          </Field>
          {filters.map(({ key, label, options }) => (
            <Field key={key} label={t(label)}>
              <Select name={key} defaultValue={params.get(key) ?? ""} options={[all, ...options]} />
            </Field>
          ))}
          <Field label={t(s.display)}>
            <fieldset className="grid grid-cols-2 gap-x-2">
              {groups.map(group => <Checkbox key={group.key} label={t(group.title)}
                name="group" value={group.key} defaultChecked={!hidden.includes(group.key)} />)}
            </fieldset>
          </Field>
          <Row className="justify-between">
            <Button variant="quiet" onClick={() => {
              onApply(clearFilters);
              onClose();
            }}>{t(s.reset)}</Button>
            <Button type="submit">{t(s.apply)}</Button>
          </Row>
        </Stack>
      </form>
    </Dialog>
  );
}

export function Areas({ board }: { board: DayBoard }) {
  const { t, allowed, say } = useDispatch();
  const [id, setId] = useState("");
  const { error, save, reset } = useSave(() => setId(""));
  const area = board.areas.find(row => row.area.id === id)?.area;
  return (
    <Stack className="p-4" gap={6}>
      <Text strong className="hidden lg:block lg:ps-10">{t(s.areas)}</Text>
      {!board.areas.length && <EmptyState title={t(s.noAreas)} />}
      {!id && <Failure error={error} />}
      {board.areas.map(({ area, planned, capacity, delivered }) => (
        <Stack key={area.id} gap={2}>
          <Row className="justify-between">
            <Text strong>{t(area.name)}</Text>
            {area.paused ? allowed("resumeArea") && <Button variant="secondary"
              onClick={() => save({ type: "resumeArea", areaId: area.id })}>{t(s.resume)}</Button>
              : allowed("pauseArea") && <Button variant="secondary"
                onClick={() => { reset(); setId(area.id); }}>{t(s.pause)}</Button>}
          </Row>
          {area.paused && <Text tone="warn"><bdi>{say(area.paused.reason)}</bdi></Text>}
          <Progress label={t(area.name)} value={planned / Math.max(1, capacity)}
            start={t(s.planned)} end={[planned, capacity].join(" / ")}
            endNote={[t(s.done), delivered].join(" ")} />
        </Stack>
      ))}
      {area && <Dialog open title={t(area.name)} onClose={() => { reset(); setId(""); }} closeLabel={t(s.close)}>
        <form onSubmit={e => {
          e.preventDefault();
          save({ type: "pauseArea", areaId: id, reason: String(new FormData(e.currentTarget).get("reason")) });
        }}>
          <Stack>
            <Field label={t(s.reason)}><TextArea name="reason" required dir="auto" /></Field>
            <Failure error={error} />
            <Button type="submit">{t(s.pause)}</Button>
          </Stack>
        </form>
      </Dialog>}
    </Stack>
  );
}
