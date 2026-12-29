"use client";

import { useId, useLayoutEffect, useRef } from "react";
import { IconButton } from "./button";
import { Icon } from "./icons";
import { Text } from "./text";
import type { DialogProps } from "./types";

// Native modal dialogs trap focus, make the rest of the page inert and stack
// correctly when a second dialog opens from a sheet.
export function useModal(open: boolean) {
  const dialog = useRef<HTMLDialogElement>(null);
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
  return dialog;
}

export function Dialog({ open, onClose, title, closeLabel, children, footer, illustration }: DialogProps) {
  const dialog = useModal(open);
  const heading = useId();
  return (
    <dialog
      className={illustration ? "ui-dialog ui-illustrated-dialog" : "ui-dialog"}
      ref={dialog}
      aria-labelledby={heading}
      onCancel={(event) => {
        // Dismissing a file chooser inside the dialog also bubbles up as "cancel".
        if (event.target !== event.currentTarget) return;
        event.preventDefault();
        onClose();
      }}
      onClose={(event) => {
        // A form with method="dialog" can close the element independently.
        if (open && !event.currentTarget.open) onClose();
      }}
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}
    >
      {illustration && <div className="ui-dialog-art">{illustration}</div>}
      <div className="ui-dialog-inner">
        <header>
          <Text id={heading} as="h2" size="title" strong>{title}</Text>
          <IconButton label={closeLabel} icon={<Icon name="close" />} onClick={onClose} />
        </header>
        <div className="ui-dialog-content">{children}</div>
        {footer != null && <footer>{footer}</footer>}
      </div>
    </dialog>
  );
}
