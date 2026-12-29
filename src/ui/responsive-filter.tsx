"use client";

import { Chips } from "./choices";
import { useDesktop } from "./frame";
import { Icon } from "./icons";
import { Menu } from "./menus";

/** Keep the active choice visible, with the full list one tap away on phones. */
export function ResponsiveFilter<T extends string>(props: {
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  const { label, value, options, onChange } = props;
  if (useDesktop()) return <Chips {...props} />;
  const active = options.find(option => option.value === value);
  return <Menu label={active ? label + " · " + active.label : label}
    trigger={<>{active?.label ?? label}<Icon name="expand" size="small" /></>}
    items={options.map(option => ({
      key: option.value, title: option.label, checked: option.value === value,
      onChoose: () => onChange(option.value),
    }))} />;
}
