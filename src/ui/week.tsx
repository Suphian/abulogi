"use client";

import type { ReactNode } from "react";
import { Text } from "./text";
import "./week.css";

type DayColumn = {
  date: string;
  title: string;
  current: boolean;
  quiet: boolean;
  note?: string;
  summary: ReactNode;
  detail?: ReactNode;
  rows: { key: string; title: string; count: number; warning?: string; onSelect(): void }[];
  onSelect(): void;
};

export function Week({ label, days }: { label: string; days: DayColumn[] }) {
  return (
    <div className="ui-week">
      <ol role="list" aria-label={label}>
        {days.map(day => (
          <li key={day.date} data-quiet={day.quiet}>
            <h2>
              <button type="button" aria-current={day.current ? "date" : undefined} onClick={day.onSelect}>
                <span className="ui-week-date">
                  <time dateTime={day.date}>{day.title}</time>
                  {day.note && <Text size="small">{day.note}</Text>}
                </span>
                <span className="ui-week-summary">{day.summary}</span>
                {day.detail}
              </button>
            </h2>
            {day.rows.map(row => (
              <button type="button" key={row.key} className="ui-week-row" disabled={!row.count} onClick={row.onSelect}>
                <span><bdi>{row.title}</bdi><strong>{row.count}</strong></span>
                {row.warning && <Text tone="bad" size="small">{row.warning}</Text>}
                <span className="sr-only">{day.title}</span>
              </button>
            ))}
          </li>
        ))}
      </ol>
    </div>
  );
}
