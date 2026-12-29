"use client";

import { cloneElement, useId, useState } from "react";
import { clsx } from "clsx";
import { FileUp, Search } from "lucide-react";
import type {
  CheckboxProps, CodeInputProps, DayInputProps, FieldProps, FileDropProps,
  MoneyInputProps, PasswordInputProps, RadioCardsProps,
  SearchInputProps, SelectOption, SelectProps, TextAreaProps, TextInputProps, TimeInputProps, WeightInputProps,
} from "./types";

export function Field({ label, optional, hint, error, children, className }: FieldProps) {
  const generated = useId();
  const id = children.props.id ?? generated;
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = clsx(children.props["aria-describedby"], hint && hintId, error && errorId);
  // A fieldset is named by reference. A label's htmlFor only works on individual controls.
  const group = children.type === RadioCards || children.type === "fieldset";
  const caption = (
    <>
      {label}
      {optional && <span className="ui-field-note"> {optional}</span>}
    </>
  );

  return (
    <div className={clsx("ui-field", className)}>
      {group ? (
        <span className="ui-field-caption" id={`${id}-label`}>{caption}</span>
      ) : (
        <label className="ui-field-caption" id={`${id}-label`} htmlFor={id}>{caption}</label>
      )}
      {cloneElement(children, {
        id,
        "aria-labelledby": group ? `${id}-label` : children.props["aria-labelledby"],
        "aria-describedby": describedBy || undefined,
        "aria-invalid": error ? true : children.props["aria-invalid"],
      })}
      {hint && <div className="ui-field-note" id={hintId}>{hint}</div>}
      {error && <div className="ui-field-error" id={errorId} role="alert">{error}</div>}
    </div>
  );
}

export function TextInput({ className, ...props }: TextInputProps) {
  return <input type="text" {...props} className={clsx("ui-control", className)} />;
}

export function TextArea({ className, ...props }: TextAreaProps) {
  return <textarea rows={3} {...props} className={clsx("ui-control", className)} />;
}

function grouped(options: SelectProps["options"]) {
  const groups: { group?: string; items: SelectOption[] }[] = [];
  for (const option of options) {
    const last = groups.at(-1);
    if (last && last.group === option.group) last.items.push(option);
    else groups.push({ group: option.group, items: [option] });
  }
  return groups;
}

export function Select({ options, className, ...props }: SelectProps) {
  return (
    <select {...props} className={clsx("ui-control", className)}>
      {grouped(options).map(({ group, items }, index) => {
        const rows = items.map(({ value, label, disabled }) => (
          <option key={value} value={value} disabled={disabled}>{label}</option>
        ));
        return group ? <optgroup key={index} label={group}>{rows}</optgroup> : rows;
      })}
    </select>
  );
}

export function MoneyInput({ className, ...props }: MoneyInputProps) {
  const signId = useId();
  // Keep the currency mark beside the leading digit even in an RTL form.
  return (
    <span className={clsx("ui-input-wrap", className)} dir="ltr">
      <span className="ui-input-mark" id={signId}>₪</span>
      <TextInput
        {...props}
        className="ui-marked-input"
        type="text"
        dir="ltr"
        inputMode="decimal"
        aria-describedby={clsx(signId, props["aria-describedby"])}
      />
    </span>
  );
}

export function WeightInput({ unit, className, ...props }: WeightInputProps) {
  const unitId = useId();
  return (
    <span className={clsx("ui-input-wrap", className)} dir="ltr">
      <TextInput
        {...props}
        className="ui-unit-input"
        type="text"
        dir="ltr"
        inputMode="decimal"
        aria-describedby={clsx(unitId, props["aria-describedby"])}
      />
      <span className="ui-input-mark ui-input-unit" id={unitId}>{unit}</span>
    </span>
  );
}

export function DayInput(props: DayInputProps) {
  return <TextInput {...props} type="date" />;
}

export function TimeInput(props: TimeInputProps) {
  return <TextInput {...props} type="time" />;
}

export function CodeInput({ className, onChange, ...props }: CodeInputProps) {
  return (
    <TextInput
      {...props}
      className={clsx("ui-code-input", className)}
      type="text"
      dir="ltr"
      inputMode="numeric"
      autoComplete="one-time-code"
      pattern="[0-9]{6}"
      maxLength={6}
      onChange={(event) => {
        const input = event.currentTarget;
        // Both Arabic digit ranges start at a multiple of 16.
        input.value = input.value
          .replace(/[٠-٩۰-۹]/g, (digit) => String(digit.charCodeAt(0) % 16))
          .replace(/\D/g, "")
          .slice(0, 6);
        onChange?.(event);
      }}
    />
  );
}

export function PasswordInput(props: PasswordInputProps) {
  return <TextInput autoComplete="current-password" {...props} type="password" />;
}

export function SearchInput({ label, className, ...props }: SearchInputProps) {
  return (
    <span className={clsx("ui-input-wrap", className)} dir={props.dir}>
      <span className="ui-input-mark ui-icon" aria-hidden="true"><Search /></span>
      <TextInput aria-label={label} {...props} type="search" className="ui-marked-input" />
    </span>
  );
}

export function Checkbox({ label, children, className, ...props }: CheckboxProps) {
  return (
    <label className={clsx("ui-choice", className)}>
      <input {...props} type="checkbox" />
      {label ?? children}
    </label>
  );
}

export function RadioCards<T extends string = string>({
  name, options, value, defaultValue, onChange, className, ...props
}: RadioCardsProps<T>) {
  return (
    <fieldset {...props} className={clsx("ui-radio-group", className)}>
      {options.map((option) => (
        <label key={option.value} className="ui-choice ui-radio-card">
          <input
            type="radio"
            name={name}
            value={option.value}
            disabled={option.disabled}
            checked={value === undefined ? undefined : value === option.value}
            defaultChecked={value === undefined ? defaultValue === option.value : undefined}
            onChange={() => onChange?.(option.value)}
          />
          <span>
            <span className="ui-field-caption">{option.title}</span>
            {option.detail && <span className="ui-field-note">{option.detail}</span>}
          </span>
        </label>
      ))}
    </fieldset>
  );
}

export function FileDrop({ label, onText, onError, className, ...props }: FileDropProps) {
  const [fileName, setFileName] = useState("");
  return (
    <label className={clsx("ui-file-drop", className)}>
      {/* The full-size native file target handles both drag and drop and the file picker. */}
      <input
        {...props}
        type="file"
        onChange={async (event) => {
          const input = event.currentTarget;
          const file = input.files?.[0];
          if (!file) return;
          setFileName(file.name);
          let text: string;
          try {
            text = await file.text();
          } catch (error) {
            if (input.files?.[0] !== file) return;
            input.value = "";
            setFileName("");
            onError?.(error as Error);
            return;
          }
          // Ignore a superseded read and allow choosing the same file again.
          if (input.files?.[0] !== file) return;
          input.value = "";
          onText(text, file);
        }}
      />
      <span className="ui-icon" aria-hidden="true"><FileUp /></span>
      <span>{label}</span>
      {fileName && <bdi className="ui-field-note">{fileName}</bdi>}
    </label>
  );
}
