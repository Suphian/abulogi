"use client";

import { ChevronDown, CircleAlert, CircleCheck, TriangleAlert } from "lucide-react";
import { useId, useLayoutEffect, useRef, useState } from "react";
import { trackPath } from "./track-path";
import type { TrackItem, TrackProps } from "./types";

type Stop = {
  id: string;
  x: number;
  y: number;
  next: boolean;
  current: boolean;
};

function measure(list: HTMLElement, marks: HTMLElement[]): Stop[] {
  const bounds = list.getBoundingClientRect();
  const rtl = getComputedStyle(list).direction === "rtl";
  return marks.map(mark => {
    const rect = mark.getBoundingClientRect();
    return {
      id: mark.id,
      x: (rtl ? bounds.right - rect.right : rect.left - bounds.left) + rect.width / 2,
      y: rect.top - bounds.top + rect.height / 2,
      next: mark.dataset.state === "next",
      current: mark.dataset.state === "current",
    };
  });
}

function Rail({ stops }: { stops: Stop[] }) {
  const id = useId();
  const previous = useRef<string | undefined>(undefined);
  const moving = useRef<{ route: string; distance: number } | null>(null);
  const dot = useRef<SVGGElement>(null);
  const fade = useRef<SVGLinearGradientElement>(null);
  const { solid, dashed, route } = trackPath(stops);
  const current = stops.findIndex(stop => stop.current);

  useLayoutEffect(() => {
    const from = stops.findIndex(stop => stop.id === previous.current);
    const target = stops[current];
    previous.current = target?.id;
    const interrupted = moving.current;
    moving.current = null;
    if (!target) return;

    function place({ x, y }: { x: number; y: number }) {
      dot.current?.setAttribute("transform", `translate(${x} ${y})`);
      fade.current?.setAttribute("gradientTransform", `translate(0 ${y})`);
    }

    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (from < 0 || from === current || motion.matches) {
      place(target);
      return;
    }

    // Measure along the full curve so a second update can pick up mid-bend.
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    function distanceTo(index: number) {
      path.setAttribute("d", trackPath(stops.slice(0, index + 1)).route);
      return path.getTotalLength();
    }
    const origin = interrupted?.route === route ? interrupted.distance : distanceTo(from);
    const delta = distanceTo(current) - origin;
    path.setAttribute("d", route);
    const duration = Math.min(420, 180 + Math.abs(delta) * 0.55);
    const start = performance.now();
    let frame: number;
    function travel(now: number) {
      const t = Math.min(1, Math.max(0, (now - start) / duration));
      if (t === 1 || motion.matches) {
        moving.current = null;
        return place(target);
      }
      const progress = t * t * (3 - 2 * t);
      const distance = origin + delta * progress;
      moving.current = { route, distance };
      place(path.getPointAtLength(distance));
      frame = requestAnimationFrame(travel);
    }
    travel(start);
    return () => cancelAnimationFrame(frame);
  }, [current, route, stops]);

  return (
    <svg aria-hidden="true" className="ui-track-rail">
      <path d={solid} />
      <path d={dashed} strokeDasharray="3 5" />
      {current >= 0 && (
        <>
          <defs>
            <linearGradient id={id} ref={fade} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="-32" y2="0">
              <stop stopOpacity="0" />
              <stop offset="1" />
              <stop offset="1" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d={solid} stroke={`url(#${id})`} strokeWidth="2" />
          <g ref={dot}>
            <circle r="8" fillOpacity=".12" />
            <circle r="4" />
          </g>
        </>
      )}
    </svg>
  );
}

const toneIcons = { good: CircleCheck, warn: TriangleAlert, bad: CircleAlert };

function Step({ item }: { item: TrackItem }) {
  const id = useId();
  const { state, title, detail, time, icon, tone } = item;
  const ToneIcon = tone && toneIcons[tone];
  const symbol = icon ?? (ToneIcon && <ToneIcon />);
  const expandable = detail != null && typeof detail !== "boolean" && detail !== "";
  const content = (
    <>
      <span id={id} className="ui-track-mark" data-state={state} aria-hidden="true" />
      {symbol && (
        <span className="ui-icon" data-tone={tone} aria-hidden="true">{symbol}</span>
      )}
      <span className="ui-track-copy">
        <span className="ui-track-title">{title}</span>
        <bdi className="ui-track-time">{time}</bdi>
      </span>
      {expandable && <ChevronDown className="ui-track-chevron" aria-hidden="true" />}
    </>
  );

  return (
    <li aria-current={state === "current" ? "step" : undefined}>
      {expandable ? (
        <details>
          <summary className="ui-track-row">{content}</summary>
          <div className="ui-track-detail">{detail}</div>
        </details>
      ) : <div className="ui-track-row">{content}</div>}
    </li>
  );
}

export function Track({ label, groups }: TrackProps) {
  const list = useRef<HTMLOListElement>(null);
  const [stops, setStops] = useState<Stop[]>([]);

  useLayoutEffect(() => {
    const root = list.current!;
    const marks = Array.from(root.querySelectorAll<HTMLElement>(".ui-track-mark"));
    const update = () => {
      const measured = measure(root, marks);
      setStops(old => old.length === measured.length && old.every((stop, i) => {
        const next = measured[i];
        return stop.id === next.id && stop.x === next.x && stop.y === next.y
          && stop.next === next.next && stop.current === next.current;
      }) ? old : measured);
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(root);
    // The summary centres its dot. The full item includes any open detail.
    for (const mark of marks) {
      observer.observe(mark.parentElement!);
      observer.observe(mark.closest("li")!);
    }
    return () => observer.disconnect();
  }, [groups]);

  return (
    <div className="ui-track">
      <ol ref={list} role="list" aria-label={label}>
        {groups.map(group => (
          <li key={group.key}>
            <div className="ui-track-row">
              <span
                className="ui-track-mark"
                aria-hidden="true"
                data-state={group.items[0]?.state === "next" ? "next" : undefined}
              />
              {group.title}
            </div>
            <ol role="list">
              {group.items.map(item => <Step key={item.key} item={item} />)}
            </ol>
          </li>
        ))}
      </ol>
      <Rail stops={stops} />
    </div>
  );
}
