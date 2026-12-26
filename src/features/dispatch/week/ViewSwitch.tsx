"use client";

import { useLang } from "@/i18n";
import { Segments } from "@/ui";
import { Icon } from "@/ui/icons";
import { s } from "../strings";
import { w } from "./strings";

type View = "list" | "map" | "week";

export function ViewSwitch({ value, onChange, compact }: {
  value: View; onChange(view: View): void; compact?: boolean;
}) {
  const { t } = useLang();
  return (
    <Segments<View> label={t(s.viewAs)} value={value} onChange={onChange}
      options={[
        { value: "list", label: t(s.list), icon: !compact && <Icon name="stops" /> },
        { value: "map", label: t(s.map), icon: !compact && <Icon name="map" /> },
        { value: "week", label: t(w.week), icon: !compact && <Icon name="calendar" /> },
      ]} />
  );
}
