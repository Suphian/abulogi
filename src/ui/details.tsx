import { clsx } from "clsx";
import { Fragment, type ReactNode } from "react";
import type {
  AvatarProps, EmptyAvatarProps, FactsProps, MeterProps, ProgressProps, StateIconProps, TagProps,
} from "./types";

const marks = {
  done: "M5 8.2l2.1 2.1L11 6.2",
  stopped: "M5.8 5.8l4.4 4.4M10.2 5.8l-4.4 4.4",
};

export function StateIcon({ shape, label }: StateIconProps) {
  const solid = shape === "done" || shape === "stopped" || shape === "closed";
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" className="ui-state"
      data-shape={shape} role={label ? "img" : undefined} aria-label={label}
      aria-hidden={label ? undefined : true} fill="currentColor">
      {solid ? <circle cx="8" cy="8" r="6.8" /> : (
        <circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" strokeWidth="1.6"
          strokeDasharray={shape === "dashed" ? "2 1.77" : undefined} />
      )}
      {shape === "third" && <path d="M8 8V4.4A3.6 3.6 0 0 1 10.912 10.116Z" />}
      {shape === "moving" && <path d="M8 8V4.4A3.6 3.6 0 1 1 5.088 10.116Z" />}
      {(shape === "done" || shape === "stopped") && (
        <path d={marks[shape]} fill="none" stroke="var(--color-surface)" strokeWidth="1.6"
          strokeLinecap="round" />
      )}
      {shape === "back" && (
        <path className="ui-back" d="M7.4 5 5.3 7.1l2.1 2.1M5.6 7.1h2.8q2.3 0 2.3 2.3v.9"
          fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
      )}
    </svg>
  );
}

export function Avatar({ name, size = "small", hue = 1 }: AvatarProps) {
  return (
    <span role="img" aria-label={name} title={name} className="ui-avatar" data-size={size} data-hue={hue}>
      {Array.from(name.trim())[0]?.toUpperCase()}
    </span>
  );
}

export function EmptyAvatar({ label }: EmptyAvatarProps) {
  return (
    <span role="img" aria-label={label} title={label} className="ui-avatar ui-avatar-empty">
      <svg width="10" height="10" viewBox="0 0 16 16" stroke="currentColor" strokeWidth="1.4"
        strokeLinecap="round" aria-hidden="true"><path d="M8 3v10M3 8h10" /></svg>
    </span>
  );
}

export function Tag({ children, className, tone = "neutral" }: TagProps) {
  return <span className={clsx("ui-tag", className)} data-tone={tone}>{children}</span>;
}

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="ui-kbd" dir="ltr">{children}</kbd>;
}

export function Facts({ items }: FactsProps) {
  return (
    <dl className="ui-facts">
      {items.map(({ key, label, value }) => (
        <Fragment key={key}><dt>{label}</dt><dd>{value}</dd></Fragment>
      ))}
    </dl>
  );
}

export function Progress({ value, label, start, end, status, startNote, endNote, moving }: ProgressProps) {
  const fraction = Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;
  return (
    <div className="ui-progress">
      {(start != null || status != null || end != null) && (
        <div><bdi>{start}</bdi>{status}<bdi>{end}</bdi></div>
      )}
      <div className="ui-progress-bar" role="progressbar" aria-label={label}
        aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(fraction * 100)} data-moving={moving}>
        <span style={{ width: `${fraction * 100}%` }} />
      </div>
      {(startNote != null || endNote != null) && <div><span>{startNote}</span><span>{endNote}</span></div>}
    </div>
  );
}

/** A small bar inside a row. The words beside it say the same thing. */
export function Meter({ value, label, moving }: MeterProps) {
  const fraction = Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;
  return (
    <span className="ui-meter" role="img" aria-label={label} data-moving={moving}>
      <span style={{ width: `${fraction * 100}%` }} />
    </span>
  );
}
