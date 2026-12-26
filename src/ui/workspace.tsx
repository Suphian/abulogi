"use client";

import { useEffect } from "react";
import { IconButton } from "./button";
import { useModal } from "./dialog";
import { PhoneSearch, useDesktop } from "./frame";
import { Icon } from "./icons";
import type { WorkspaceProps } from "./types";

function Side({ title, inlineTitle, closeLabel, onClose, children }: NonNullable<WorkspaceProps["side"]>) {
  const desktop = useDesktop();
  const dialog = useModal(!desktop);
  useEffect(() => {
    if (!desktop) return;
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape" && !event.defaultPrevented && !document.querySelector("dialog[open]")) {
        onClose();
      }
    }
    document.addEventListener("keydown", escape);
    return () => document.removeEventListener("keydown", escape);
  }, [desktop, onClose]);

  if (desktop) {
    return (
      <aside className="ui-side" aria-label={title}>
        <IconButton className="ui-side-close" label={closeLabel} icon={<Icon name="close" />} onClick={onClose} />
        {children}
      </aside>
    );
  }
  return (
    <dialog className="ui-side" ref={dialog} aria-label={title}
      onCancel={event => { event.preventDefault(); onClose(); }}>
      {inlineTitle
        ? <IconButton className="ui-side-close" label={closeLabel} icon={<Icon name="back" />} onClick={onClose} />
        : <header className="ui-side-header">
            <IconButton label={closeLabel} icon={<Icon name="back" />} onClick={onClose} />
            <h2>{title}</h2>
          </header>}
      {children}
    </dialog>
  );
}

export function Workspace({ title, back, actions, bar, children, side, width = "full" }: WorkspaceProps) {
  return (
    <div className="ui-workspace">
      <div className="ui-work-column">
        <header className="ui-work-title">
          {back && <IconButton href={back.href} label={back.label} icon={<Icon name="back" />} />}
          <h1>{title}</h1>
          {actions}
          <PhoneSearch />
        </header>
        {bar != null && typeof bar !== "boolean" && <div className="ui-work-bar">{bar}</div>}
        <div className="ui-work-scroll">
          <div className="ui-work-content" data-width={width}>{children}</div>
        </div>
      </div>
      {side && <Side {...side} />}
    </div>
  );
}
