"use client";

import type { KeyboardEvent } from "react";
import type { ChipsProps, SegmentsProps, TabsProps } from "./types";

export function Tabs<T extends string>({ options, value, onChange, label }: TabsProps<T>) {
  const selected = options.find((item) => item.value === value && !item.disabled);
  const focusable = selected ?? options.find((item) => !item.disabled);

  function navigate(event: KeyboardEvent<HTMLDivElement>) {
    const list = event.currentTarget;
    const tabs = Array.from(list.querySelectorAll<HTMLButtonElement>("button:enabled"));
    const current = tabs.indexOf(event.target as HTMLButtonElement);
    if (current < 0) return;

    const forward = getComputedStyle(list).direction === "rtl" ? -1 : 1;
    let next: number;
    switch (event.key) {
      case "Home": next = 0; break;
      case "End": next = tabs.length - 1; break;
      case "ArrowRight": next = current + forward; break;
      case "ArrowLeft": next = current - forward; break;
      default: return;
    }
    event.preventDefault();
    const tab = tabs[(next + tabs.length) % tabs.length];
    tab.focus();
    tab.click();
  }

  return (
    <div className="ui-tabs" role="tablist" aria-label={label} onKeyDown={navigate}>
      {options.map((item) => (
        <button
          type="button"
          role="tab"
          key={item.value}
          disabled={item.disabled}
          tabIndex={item === focusable ? 0 : -1}
          aria-selected={item === selected}
          aria-controls={item.controls}
          onClick={() => { if (item !== selected) onChange(item.value); }}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}

export function Chips<T extends string>({ options, value, onChange, label }: ChipsProps<T>) {
  return (
    <div className="ui-chips" role="group" aria-label={label}>
      {options.map((item) => (
        <button
          type="button"
          key={item.value}
          disabled={item.disabled}
          aria-pressed={value === item.value}
          aria-controls={item.controls}
          onClick={() => onChange(item.value)}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}

/** Two or three ways to look at the same thing, such as a list and a map. */
export function Segments<T extends string>({ options, value, onChange, label, full }: SegmentsProps<T>) {
  return (
    <div className="ui-segments" data-full={full || undefined} role="group" aria-label={label}>
      {options.map((item) => (
        <button type="button" key={item.value} aria-pressed={value === item.value}
          onClick={() => { if (value !== item.value) onChange(item.value); }}>
          {item.icon}
          <span>{item.label}</span>
          {item.count !== undefined && <span className="ui-segment-count">{item.count}</span>}
        </button>
      ))}
    </div>
  );
}
