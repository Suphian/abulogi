"use client";

import { useEffect, useRef, type ReactNode } from "react";
import "./thread.css";

type Item = { key: string; label: ReactNode; time: ReactNode; content: ReactNode; pending?: boolean };

export function Thread({ label, items, current }: { label: string; items: Item[]; current: string }) {
  const selected = useRef<HTMLLIElement>(null);
  useEffect(() => {
    // A phone's containing dialog opens after mount. Only position the view
    // on navigation, never while someone is reading or answering an item.
    const frame = requestAnimationFrame(() => selected.current?.scrollIntoView({ block: "center" }));
    return () => cancelAnimationFrame(frame);
  }, [current]);

  return <ol className="ui-thread" role="list" aria-label={label}>
    {items.map(item => <li key={item.key} ref={item.key === current ? selected : undefined}
      data-pending={item.pending || undefined} aria-current={item.key === current || undefined}>
      <div className="ui-thread-meta">
        <span>{item.label}</span>
        {item.time}
      </div>
      {item.content}
    </li>)}
  </ol>;
}
