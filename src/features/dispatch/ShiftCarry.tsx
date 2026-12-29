"use client";

import { carryFor } from "@/domain/shift";
import { formatDay } from "@/i18n";
import { Line, Ltr, Section, Text } from "@/ui";
import { Icon } from "@/ui/icons";
import { useDispatch } from "./shared";
import { shiftWords as w } from "./shift/strings";

export function ShiftCarry() {
  const { state, actor, now, t, lang } = useDispatch();
  const items = carryFor(state, actor, now);
  if (!items.length) return null;
  return (
    <Section title={t(w.carried)}>
      {items.map(item => (
        <Line key={item.id} href={"/dispatch/parcels/" + item.id} icon={<Icon name="parcel" />}
          title={<><Ltr>{item.id}</Ltr> · {item.driver && t(item.driver)}</>}
          note={<bdi>{item.reason}</bdi>}
          end={<Text tone={item.due ? "warn" : "muted"}>{t(w.until, { day: formatDay(item.until, lang) })}</Text>}
          endNote={item.due && t(w.due)} />
      ))}
    </Section>
  );
}
