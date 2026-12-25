"use client";

import { X } from "lucide-react";
import { useId, useLayoutEffect, useRef } from "react";
import { IconButton } from "./button";
import { Text } from "./text";
import type { DialogProps } from "./types";

export function Dialog({ open, onClose, title, closeLabel, children, footer }: DialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useId();

  useLayoutEffect(() => {
    const element = dialog.current;
    if (!element || !open) return;
    const trigger = document.activeElement;
    element.showModal();
    return () => {
      element.close();
      if (trigger instanceof HTMLElement && trigger.isConnected) {
        trigger.focus({ preventScroll: true });
      }
    };
  }, [open]);

  return (
    <dialog
      className="ui-dialog"
      ref={dialog}
      aria-labelledby={heading}
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      onClose={(event) => {
        // A form with method="dialog" can close the element independently.
        if (open && !event.currentTarget.open) onClose();
      }}
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}
    >
      <div className="ui-dialog-inner">
        <header>
          <Text id={heading} as="h2" size="title" strong>{title}</Text>
          <IconButton label={closeLabel} icon={<X />} onClick={onClose} />
        </header>
        <div className="ui-dialog-content">{children}</div>
        {footer != null && <footer>{footer}</footer>}
      </div>
    </dialog>
  );
}
