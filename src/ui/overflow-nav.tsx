"use client";

import { useState, type ReactNode } from "react";
import { IconButton } from "./button";
import { Dialog } from "./dialog";
import { Icon } from "./icons";

export function OverflowNav({ label, active, children, closeLabel }: {
  label: string; active: boolean; children: ReactNode; closeLabel: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <IconButton label={label} icon={<Icon name="menu" />} aria-haspopup="dialog"
        aria-expanded={open} data-active={active} onClick={() => setOpen(true)} />
      {open && <Dialog open title={label} closeLabel={closeLabel} onClose={() => setOpen(false)}>
        <div onClick={event => { if ((event.target as Element).closest("a")) setOpen(false); }}>
          {children}
        </div>
      </Dialog>}
    </>
  );
}
