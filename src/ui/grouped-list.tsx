"use client";

import Link from "next/link";
import { useId, useState, type KeyboardEvent, type MouseEvent } from "react";
import type { GroupedListProps, LineProps, LineGroup as Group } from "./types";

// Keep the data type and component available under the same name in the barrel.
export type LineGroup = Group;

export function Line({
  icon, id, title, note, tags, meta, end, endNote, person, href, onSelect, selected, check, action, stacked, priorityNote,
}: LineProps) {
  const uid = useId();
  const row = {
    className: "ui-row-action",
    "aria-labelledby": uid,
    "aria-current": selected || undefined,
    onClick(event: MouseEvent<HTMLElement>) {
      if (event.metaKey || event.altKey || event.shiftKey || event.ctrlKey) return;
      // Pointer activation in Safari doesn't always focus the trigger.
      event.currentTarget.focus({ preventScroll: true });
      onSelect?.();
    },
  };
  return (
    <div className="ui-line" data-selected={selected} data-stacked={stacked} data-priority-note={priorityNote}>
      {check && (
        <label className="ui-line-check">
          <input type="checkbox" checked={check.checked} aria-label={check.label}
            onChange={event => check.onChange(event.currentTarget.checked)} />
        </label>
      )}
      {href ? <Link {...row} href={href} prefetch={false} />
        : onSelect && <button type="button" {...row} />}
      <div id={uid} className="ui-line-info">
        <span className="ui-line-icon">{icon}</span>
        {id != null && <bdi dir="ltr" className="ui-line-id">{id}</bdi>}
        <div className="ui-line-copy">
          <span className="ui-line-title">{title}</span>
          <span className="ui-line-note">
            {note}
            {meta?.map(column => column.phone && (
              <span className="ui-line-extra" data-separated={note != null} key={column.key}>{column.value}</span>
            ))}
          </span>
        </div>
        {tags != null && <span className="ui-line-tags">{tags}</span>}
        {meta?.map(column => (
          <span key={column.key} className="ui-line-meta" style={{ width: column.width }}>{column.value}</span>
        ))}
        {(end != null || endNote != null) && (
          <span className="ui-line-tail">
            {endNote != null && <bdi className="ui-line-time">{endNote}</bdi>}
            {end != null && <bdi className="ui-line-end">{end}</bdi>}
          </span>
        )}
        {person != null && <span className="ui-line-person">{person}</span>}
      </div>
      {action != null && <div className="ui-line-action">{action}</div>}
    </div>
  );
}

export function LineGroup({ icon, title, count, action, startsClosed, lines }: LineGroup) {
  const [closed, setClosed] = useState(!!startsClosed);
  const uid = useId();
  return (
    <section className="ui-line-group" aria-labelledby={uid}>
      <div className="ui-group-head">
        <h2>
          <button type="button" aria-expanded={!closed} aria-controls={uid + "-rows"}
            onClick={() => setClosed(!closed)}>
            {icon}<span id={uid}>{title}</span><span className="ui-count">{count}</span>
          </button>
        </h2>
        {action}
      </div>
      <ul role="list" hidden={closed} id={uid + "-rows"}>
        {lines.map(({ key, ...line }) => <li key={key}><Line {...line} /></li>)}
      </ul>
    </section>
  );
}

function navigate(event: KeyboardEvent<HTMLDivElement>) {
  if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
  const target = event.target as HTMLElement;
  if (!target.matches(".ui-row-action, .ui-group-head h2 > button")) return;
  if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
  const rows = Array.from(event.currentTarget.querySelectorAll<HTMLElement>(
    ".ui-line-group > ul:not([hidden]) .ui-line > .ui-row-action",
  ));
  if (!rows.length) return;
  event.preventDefault();
  let index = rows.indexOf(target);
  if (event.key === "Home") index = 0;
  else if (event.key === "End") index = rows.length - 1;
  else {
    if (index < 0) {
      // Start from the header's position, even when that group is folded.
      const after = rows.findIndex(row => target.compareDocumentPosition(row) & Node.DOCUMENT_POSITION_FOLLOWING);
      index = after < 0 ? rows.length : after;
      if (event.key === "ArrowUp") index--;
    } else index += event.key === "ArrowDown" ? 1 : -1;
  }
  const next = rows[Math.max(0, Math.min(rows.length - 1, index))];
  next.focus({ preventScroll: true });
  next.scrollIntoView({ block: "nearest", inline: "nearest" });
  // Native links and buttons already handle Enter.
}

export function GroupedList({ label, groups, empty }: GroupedListProps) {
  return (
    <div className="ui-grouped" role="region" aria-label={label} onKeyDown={navigate}>
      {groups.length ? groups.map(({ key, ...group }) => <LineGroup key={key} {...group} />) : empty}
    </div>
  );
}
