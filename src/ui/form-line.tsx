import { clsx } from "clsx";
import { Icon } from "./icons";
import type { ChoiceLineProps, SwitchProps } from "./types";
import "./form-line.css";

/** One line in a form that opens its choices: a name, what is chosen now, and a chevron. */
export function ChoiceLine({ label, value, className, onClick, ...button }: ChoiceLineProps) {
  return (
    <button type="button" aria-haspopup="dialog" {...button} className={clsx("ui-form-line", className)}
      onClick={event => {
        // Safari leaves focus elsewhere on pointer clicks. Give the dialog a return target.
        event.currentTarget.focus({ preventScroll: true });
        onClick?.(event);
      }}>
      <span className="ui-form-line-name">{label}</span>{" "}
      <span className="ui-form-line-value">{value}</span>
      <Icon name="expand" />
    </button>
  );
}

/** One line in a form that is on or off. The knob moves, so color is never the only sign. */
export function Switch({ label, icon, className, ...input }: SwitchProps) {
  return (
    <label className={clsx("ui-form-line", className)}>
      {icon}
      <span className="ui-form-line-name">{label}</span>
      <input {...input} type="checkbox" role="switch" className="ui-switch" />
    </label>
  );
}
