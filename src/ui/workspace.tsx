"use client";

import { useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import { IconButton } from "./button";
import { useModal } from "./dialog";
import { HeaderTitle, useBack, useDesktop } from "./frame";
import { Icon } from "./icons";
import type { BackLink, WorkspaceProps } from "./types";

function BackArrow({ href, label, go }: BackLink) {
  return <IconButton href={href} label={label} icon={<Icon name="back" />} replace
    onNavigate={go && (event => { event.preventDefault(); go(); })} />;
}

function Side({ title, inlineTitle, closeLabel, onClose, children, arrived }: NonNullable<WorkspaceProps["side"]> & {
  arrived: boolean;
}) {
  const desktop = useDesktop();
  const known = useBack();
  // A panel that was open from the start covers a list this person has not seen.
  const from = arrived ? known : undefined;
  const label = from?.label ?? closeLabel;
  const leave = from?.go ?? onClose;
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
      onCancel={event => { event.preventDefault(); leave(); }}>
      {inlineTitle
        ? <IconButton className="ui-side-close" label={label} icon={<Icon name="back" />} onClick={leave} />
        : <header className="ui-side-header">
            <IconButton label={label} icon={<Icon name="back" />} onClick={leave} />
            <h2>{title}</h2>
          </header>}
      {children}
    </dialog>
  );
}

export function Workspace({ title, back, actions, bar, children, side, width = "full" }: WorkspaceProps) {
  const known = useBack(back?.href);
  const headerTitle = useContext(HeaderTitle);
  const showTitle = !headerTitle || title !== headerTitle;
  const [arrived] = useState(!!side);
  const list = useRef<HTMLDivElement>(null);
  // The trail keeps this place on laptops. Phones scroll the window, and the browser puts that back.
  useLayoutEffect(() => { list.current!.scrollTop = window.history.state?.top ?? 0; }, []);
  return (
    <div className="ui-workspace">
      <div className="ui-work-column">
        {(showTitle || back || actions) && <header className="ui-work-title">
          {back && <BackArrow {...(known ?? back)} />}
          {showTitle && <h1>{title}</h1>}
          {actions}
        </header>}
        {bar != null && typeof bar !== "boolean" && <div className="ui-work-bar">{bar}</div>}
        <div className="ui-work-scroll" ref={list}>
          <div className="ui-work-content" data-width={width}>{children}</div>
        </div>
      </div>
      {side && <Side {...side} arrived={arrived} />}
    </div>
  );
}
