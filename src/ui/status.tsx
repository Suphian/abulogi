import { clsx } from "clsx";
import { CircleAlert, CircleCheck, Info, TriangleAlert } from "lucide-react";
import { StateIcon } from "./details";
import { Text } from "./text";
import type {
  BarListProps, EmptyStateProps, NoticeProps, PillProps, SkeletonProps, StatProps, TimelineProps,
} from "./types";

export function Pill({ tone, icon, children, className }: PillProps) {
  return (
    <span className={clsx("ui-pill", className)} data-tone={tone}>
      {icon != null && <span className="ui-icon" aria-hidden="true">{icon}</span>}
      {children}
    </span>
  );
}

export function Stat({ label, value, detail, tone = "neutral" }: StatProps) {
  return (
    <dl className="ui-stat" data-tone={tone}>
      <dt>{label}</dt>
      <dd>{value}</dd>
      {detail != null && <dd>{detail}</dd>}
    </dl>
  );
}

export function BarList({ items }: BarListProps) {
  const max = items.reduce((largest, { value }) => Math.max(largest, Math.abs(value)), 0);
  return (
    <ul role="list" className="ui-stack">
      {items.map(({ label, value, display }, index) => (
        <li className="ui-bar" key={index}>
          <div className="flex justify-between gap-3">
            <span>{label}</span>
            <span className="ui-strong">{display}</span>
          </div>
          <div aria-hidden="true" className="ui-bar-track">
            <div style={{ width: max ? `${Math.abs(value) / max * 100}%` : 0 }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

export function Timeline({ items }: TimelineProps) {
  return (
    <ol role="list" className="ui-timeline">
      {items.map(({ title, detail, time, done, tone }, index) => (
        <li key={index} data-tone={tone ?? (done ? "info" : "neutral")}>
          <div className="ui-timeline-mark" aria-hidden="true">{done && <StateIcon shape="done" />}</div>
          <div className="min-w-0 flex-1">
            <div className="ui-timeline-event">
              <Text strong>{title}</Text>
              <Text tone="muted" size="small">{time}</Text>
            </div>
            {detail != null && <Text as="div" tone="muted">{detail}</Text>}
          </div>
        </li>
      ))}
    </ol>
  );
}

const icons = { neutral: Info, info: Info, good: CircleCheck, warn: TriangleAlert, bad: CircleAlert };

export function Notice({ tone, title, children }: NoticeProps) {
  const Icon = icons[tone];
  return (
    <div className="ui-notice" data-tone={tone} role={tone === "bad" ? "alert" : "status"}>
      <span className="ui-icon" aria-hidden="true"><Icon /></span>
      <div className="min-w-0">
        <div className="ui-strong">{title}</div>
        {children != null && <div className="mt-1">{children}</div>}
      </div>
    </div>
  );
}

export function EmptyState({ title, detail, action }: EmptyStateProps) {
  return (
    <div className="ui-empty">
      <Text as="h3" size="lead" strong>{title}</Text>
      {detail != null && <Text as="div" tone="muted">{detail}</Text>}
      {action != null && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function Skeleton({ lines = 3, className, label }: SkeletonProps) {
  return (
    <div role="status" className={clsx("ui-skeleton", className)}>
      {label && <span className="sr-only">{label}</span>}
      {Array.from({ length: lines }, (_, index) => <div aria-hidden="true" key={index} />)}
    </div>
  );
}
