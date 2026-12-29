"use client";

import { useId, useRef, useState, type ComponentType, type KeyboardEvent, type ReactNode } from "react";
import { TextInput } from "./fields";
import type { TextInputProps } from "./types";

export type Suggestion = { key: string; title: string; note?: ReactNode };
export type SuggestInputProps = TextInputProps & {
  /** The field itself, such as PhoneInput. A plain text field if left out. */
  control?: ComponentType<TextInputProps>;
  /** What to offer for the current value. An empty list shows nothing. */
  suggestions: readonly Suggestion[];
  onChoose: (key: string) => void;
  /** Names the list for a screen reader. */
  listLabel: string;
  /** Read aloud while the list is open, such as "3 customers", and after choosing. */
  countText: string;
  chosenText: string;
};

/** A text field with a short list under it. Typing opens it. So do the arrow keys, or a tap while it is empty.
 * Nothing is highlighted until the person asks for it, so Enter still submits what was typed. */
export function SuggestInput({
  control: Control = TextInput, suggestions, onChoose, listLabel, countText, chosenText, onChange, onClick, onKeyDown, onBlur, ...props
}: SuggestInputProps) {
  const id = useId();
  const touch = useRef(false);
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(-1);
  const [chosen, setChosen] = useState(false);
  const shown = open && suggestions.length > 0;
  const active = shown && highlight < suggestions.length ? highlight : -1;

  function show(expanded: boolean) {
    setOpen(expanded);
    setHighlight(-1);
    if (expanded) setChosen(false);
  }

  function choose(index: number) {
    show(false);
    setChosen(true);
    onChoose(suggestions[index].key);
  }

  function navigate(event: KeyboardEvent<HTMLInputElement>) {
    onKeyDown?.(event);
    if (event.nativeEvent.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const last = suggestions.length - 1;
    if ((event.key === "ArrowDown" || event.key === "ArrowUp") && last >= 0) {
      const next = event.key === "ArrowDown" ? active + 1 : active - 1;
      show(true);
      setHighlight(next > last ? 0 : next < 0 ? last : next);
    } else if (event.key === "Enter" && active >= 0) choose(active);
    else if (event.key === "Escape" && shown) {
      event.stopPropagation();
      show(false);
    } else return;
    event.preventDefault();
  }

  return (
    <div className="ui-suggest">
      <Control {...props} role="combobox" aria-autocomplete="list" aria-expanded={shown}
        aria-controls={shown ? id : undefined} aria-activedescendant={active >= 0 ? id + "-" + active : undefined}
        onChange={event => { show(true); onChange?.(event); }}
        onClick={event => { if (!event.currentTarget.value) show(true); onClick?.(event); }}
        onKeyDown={navigate}
        onBlur={event => { show(false); onBlur?.(event); }} />
      {shown && (
        <div role="listbox" id={id} aria-label={listLabel}>
          {suggestions.map(({ key, title, note }, index) => (
            <div role="option" key={key} id={id + "-" + index} aria-selected={index === active}
              onPointerDown={event => { touch.current = event.pointerType === "touch"; }}
              onPointerMove={event => { if (event.pointerType === "mouse" && index !== active) setHighlight(index); }}
              onMouseDown={event => event.preventDefault()}
              onClick={() => {
                choose(index);
                // Put the phone's keyboard away, so the filled form is in view.
                if (touch.current && document.activeElement instanceof HTMLElement) document.activeElement.blur();
              }}>
              <bdi>{title}</bdi>{note && <small>{note}</small>}
            </div>
          ))}
        </div>
      )}
      <span role="status" className="sr-only">{shown ? countText : chosen ? chosenText : ""}</span>
    </div>
  );
}
