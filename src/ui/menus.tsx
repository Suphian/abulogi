"use client";

import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { useModal } from "./dialog";
import { Kbd } from "./details";
import { Icon } from "./icons";
import { words } from "./strings";
import type { CommandMenuProps, MenuProps } from "./types";

function normalize(value: string) {
  return value.normalize("NFKD").toLowerCase()
    .replace(/[\p{M}ـ\u2066-\u2069]/gu, "")
    .replace(/[ٱٲٳٵ]/g, "ا").replace(/[ىیېے]/g, "ي");
}

export function matchingCommands(groups: CommandMenuProps["groups"], query: string) {
  const words = normalize(query).trim().split(/\s+/);
  return groups.map(group => ({
    ...group,
    items: group.items.filter(item => {
      const text = normalize([item.title, item.note, item.find].join(" "));
      return words.every(word => text.includes(word));
    }),
  })).filter(group => group.items.length);
}

function move(key: string, current: number, length: number) {
  switch (key) {
    case "ArrowDown": return (current + 1) % length;
    case "ArrowUp": return (current + length - 1) % length;
    case "Home": return 0;
    case "End": return length - 1;
  }
}

export function CommandMenu(props: CommandMenuProps) {
  return props.open ? <Commands {...props} /> : null;
}

function Commands({ label, placeholder, groups, empty, query, onQuery, onClose }: CommandMenuProps) {
  const id = useId();
  const dialog = useModal(true);
  const [selection, setSelection] = useState({ query, index: 0 });
  const matches = matchingCommands(groups, query);
  const rows = matches.flatMap(group => group.items);
  const active = query === selection.query && rows[selection.index] ? selection.index : 0;
  const optionId = (index: number) => id + "-" + index;
  const activeId = rows.length ? optionId(active) : undefined;

  useLayoutEffect(() => {
    if (activeId) document.getElementById(activeId)?.scrollIntoView({ block: "nearest" });
  }, [activeId, query]);

  function navigate(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing || !rows.length || event.metaKey || event.ctrlKey || event.shiftKey) return;
    const next = move(event.key, active, rows.length);
    if (next !== undefined) {
      event.preventDefault();
      setSelection({ query, index: next });
    } else if (event.key === "Enter") {
      event.preventDefault();
      rows[active].onChoose();
    }
  }

  return (
    <dialog ref={dialog} className="ui-dialog ui-command" aria-label={label}
      onClick={event => { if (event.target === event.currentTarget) onClose(); }}
      onCancel={event => { event.preventDefault(); onClose(); }}>
      <div className="ui-command-inner">
        <div className="ui-command-input">
          <Icon name="search" />
          <input role="combobox" autoComplete="off" aria-label={label} aria-autocomplete="list"
            aria-expanded="true" aria-controls={id} aria-activedescendant={activeId} value={query}
            placeholder={placeholder} onKeyDown={navigate}
            onChange={event => {
              const value = event.currentTarget.value;
              setSelection({ query: value, index: 0 });
              onQuery(value);
            }} />
          <button type="button" onClick={onClose} className="ui-command-dismiss">
            <span className="sr-only ui-en">{words.close.en}</span>
            <span className="sr-only ui-ar">{words.close.ar}</span>
            <span aria-hidden="true"><Kbd>Esc</Kbd></span>
            <Icon name="close" />
          </button>
        </div>
        <div className="ui-options" role="listbox" id={id} aria-label={label}>
          {matches.map(group => {
            const start = rows.indexOf(group.items[0]);
            return (
              <div role="group" aria-label={group.title} key={group.key}>
                <div className="ui-options-title" aria-hidden="true">{group.title}</div>
                {group.items.map((item, i) => (
                  <div role="option" key={item.key} id={optionId(start + i)}
                    aria-selected={start + i === active}
                    onPointerMove={event => {
                      if (event.pointerType === "mouse" && active !== start + i) {
                        setSelection({ query, index: start + i });
                      }
                    }}
                    onMouseDown={event => event.preventDefault()} onClick={item.onChoose}>
                    {item.icon}<bdi>{item.title}</bdi>{item.note && <bdi>{item.note}</bdi>}
                  </div>
                ))}
              </div>
            );
          })}
        </div>
        {!rows.length && <div className="ui-command-empty" role="status">{empty}</div>}
      </div>
    </dialog>
  );
}

export function Menu({ label, labelledBy, items, trigger, disabled }: MenuProps) {
  const uid = useId();
  const button = useRef<HTMLButtonElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const [first, setFirst] = useState<number | null>(null);
  const open = first != null;

  useLayoutEffect(() => {
    const panel = popup.current;
    const anchor = button.current;
    if (!panel || !anchor || first == null) return;
    // The top layer escapes scrolling tables, sticky headers and modal sheets.
    panel.showPopover();
    function position() {
      if (!anchor || !panel) return;
      const rect = anchor.getBoundingClientRect();
      const rtl = getComputedStyle(anchor).direction === "rtl";
      const fromStart = rtl ? window.innerWidth - rect.right : rect.left;
      const below = rect.bottom + 4;
      const above = rect.top - panel.offsetHeight - 4;
      panel.style.insetInlineStart = Math.max(8, Math.min(fromStart, window.innerWidth - panel.offsetWidth - 8)) + "px";
      panel.style.insetBlockStart = Math.max(8, below + panel.offsetHeight <= window.innerHeight - 8
        ? below : above) + "px";
    }
    position();
    panel.querySelectorAll("button")[first]?.focus({ preventScroll: true });
    function dismiss(event: Event) {
      if (!panel?.contains(event.target as Node) && !anchor?.contains(event.target as Node)) setFirst(null);
    }
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
    window.addEventListener("resize", position);
    document.addEventListener("scroll", position, true);
    return () => {
      panel.hidePopover();
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("focusin", dismiss);
      window.removeEventListener("resize", position);
      document.removeEventListener("scroll", position, true);
    };
  }, [first]);

  function close() {
    setFirst(null);
    button.current?.focus({ preventScroll: true });
  }

  return (
    <>
      <button type="button" ref={button} aria-haspopup="menu" aria-label={label} aria-labelledby={labelledBy}
        aria-expanded={open} aria-controls={uid} className="ui-menu-trigger" disabled={disabled || !items.length}
        onClick={() => setFirst(open ? null : 0)}
        onKeyDown={event => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            setFirst(event.key === "ArrowDown" ? 0 : items.length - 1);
          }
        }}>
        {trigger}
      </button>
      <div ref={popup} popover="manual" role="menu" id={uid} className="ui-menu" aria-label={label} aria-labelledby={labelledBy}
        onKeyDown={event => {
          if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            close();
          } else if (event.key === "Tab") {
            close();
          } else {
            const buttons = Array.from(event.currentTarget.querySelectorAll("button"));
            const next = move(event.key, buttons.indexOf(event.target as HTMLButtonElement), buttons.length);
            if (next !== undefined) {
              event.preventDefault();
              buttons[next].focus();
            }
          }
        }}>
        {items.map(item => (
          <button type="button" tabIndex={-1} key={item.key} data-danger={item.danger}
            role={item.checked == null ? "menuitem" : "menuitemcheckbox"} aria-checked={item.checked}
            onClick={() => { close(); item.onChoose(); }}>
            {item.icon}<bdi>{item.title}</bdi>{item.note && <bdi>{item.note}</bdi>}{item.checked && <Icon name="check" />}
          </button>
        ))}
      </div>
    </>
  );
}
