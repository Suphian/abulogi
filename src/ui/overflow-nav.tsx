"use client";

import { Ellipsis } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";

export function OverflowNav({ label, accessibleName, active, children }: {
  label?: string; accessibleName: string; active: boolean; children: ReactNode;
}) {
  const menu = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const element = menu.current;
    function dismiss(event: Event) {
      if (element?.open && !element.contains(event.target as Node)) element.open = false;
    }
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("focusin", dismiss);
    };
  }, []);

  return (
    <details
      className="ui-nav-more"
      ref={menu}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.currentTarget.open = false;
          event.currentTarget.querySelector("summary")?.focus();
        }
      }}
      onClick={(event) => {
        if ((event.target as Element).closest("a")) event.currentTarget.open = false;
      }}
    >
      <summary className="ui-nav-link" aria-label={accessibleName} data-active={active}>
        <span className="ui-icon" aria-hidden="true"><Ellipsis /></span>
        {label}
      </summary>
      <div className="ui-nav-menu">{children}</div>
    </details>
  );
}
