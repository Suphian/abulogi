"use client";

import { useState, type ReactNode } from "react";
import { Dialog } from "./dialog";
import { Icon } from "./icons";

export function OverflowNav({ label, accessibleName, active, children, closeLabel }: {
  label?: string; accessibleName: string; active: boolean; children: ReactNode; closeLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="ui-nav-link" aria-haspopup="dialog" aria-expanded={open}
        aria-label={accessibleName} data-active={active}
        onClick={event => { event.currentTarget.focus({ preventScroll: true }); setOpen(true); }}>
        <Icon name="more" /><span>{label}</span>
      </button>
      <Dialog open={open} title={label ?? accessibleName} closeLabel={closeLabel ?? accessibleName}
        onClose={() => setOpen(false)}>
        <div onClick={event => { if ((event.target as Element).closest("a")) setOpen(false); }}>
          {children}
        </div>
      </Dialog>
    </>
  );
}
