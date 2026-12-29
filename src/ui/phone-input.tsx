"use client";

import { clsx } from "clsx";
import { useEffect, useId, useRef, useState, type ChangeEvent } from "react";
import { Flag } from "./flags";
import { Icon } from "./icons";
import { Menu } from "./menus";
import { editPhone, phoneCode, phoneValue, readPhone, readPhoneOrEmail, type Phone, type PhoneCode } from "./phone";
import { words } from "./strings";
import type { PhoneInputProps } from "./types";

const usual: readonly PhoneCode[] = ["970", "972"];

/** CSS shows the one that the page is in. */
function Word({ of }: { of: keyof typeof words }) {
  return <><span className="ui-en">{words[of].en}</span><span className="ui-ar">{words[of].ar}</span></>;
}

/** A phone number behind the flag and code of its country. It groups itself while it is typed
 * or pasted, in any common form. The caller gets the plain number: 0599000001, or
 * +972599000001 when the code is not +970. */
export function PhoneInput({
  codes = usual, orEmail, id, name, value, defaultValue, onChange, onBlur, disabled, autoComplete = "tel", className, ...props
}: PhoneInputProps) {
  const field = useRef<HTMLSpanElement>(null);
  const codeId = useId();
  const [own, setOwn] = useState(() => read(String(value ?? defaultValue ?? ""), { text: "" }));
  // The caller's value wins once it differs. Ours also remembers the code picked before any digit.
  const phone = value === undefined || value === phoneValue(own, codes) ? own : read(String(value), { text: "" });
  const code = phoneCode(phone, codes);

  function read(text: string, before: Phone): Phone {
    return orEmail ? readPhoneOrEmail(text, before, codes) : readPhone(text, before.code ?? codes[0], codes);
  }

  function type(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const { inputType, isComposing } = event.nativeEvent as InputEvent;
    if (isComposing) {
      // Rewriting a word that a keyboard is still building would repeat it. Leaving the field tidies it.
      setOwn({ ...phone, text: input.value });
      onChange?.(event);
      return;
    }
    const { caret, ...next } = editPhone(phone, input.value, input.selectionStart ?? input.value.length, codes, inputType, orEmail);
    setOwn(next);
    // Callers read the plain number from the input. The person keeps seeing it grouped.
    input.value = phoneValue(next, codes);
    onChange?.(event);
    input.value = next.text;
    input.setSelectionRange(caret, caret);
  }

  // Picking a code is the same as typing it in front of the number, so callers hear about it too.
  function pick(next: PhoneCode) {
    const input = field.current!.querySelector("input")!;
    // React ignores a value that is set the ordinary way.
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "+" + next + phone.text);
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.focus();
  }

  // Forms that are read all at once get the plain number too.
  useEffect(() => {
    const input = field.current?.querySelector("input");
    const form = input?.form;
    if (!form || !name) return;
    function send({ formData }: FormDataEvent) {
      if (!formData.has(name!)) return;
      // A browser can fill the box before the page is ready to notice.
      formData.set(name!, phoneValue(input!.value === phone.text ? phone : read(input!.value, phone), codes));
    }
    form.addEventListener("formdata", send);
    return () => form.removeEventListener("formdata", send);
  });

  return (
    <span className={clsx("ui-control ui-phone", className)} dir="ltr" ref={field}>
      {code && (
        <Menu labelledBy={clsx(codeId, id && `${id}-label`)} disabled={disabled}
          trigger={
            <span className="ui-phone-code" id={codeId}>
              <span className="sr-only"><Word of="code" /> <Word of={code} /></span>
              <Flag code={code} />
              +{code}
              <Icon name="expand" size="small" />
            </span>
          }
          items={codes.map(key => ({
            key, checked: key === code, onChoose: () => pick(key), icon: <Flag code={key} />,
            title: <><span className="ui-phone-country"><Word of={key} /></span><bdi dir="ltr">+{key}</bdi></>,
          }))} />
      )}
      <input {...props} id={id} name={name} disabled={disabled} autoComplete={autoComplete} dir="ltr"
        type={orEmail ? "text" : "tel"} inputMode={orEmail ? undefined : "tel"}
        value={phone.text} onChange={type}
        onBlur={event => {
          setOwn(read(event.currentTarget.value, phone));
          onBlur?.(event);
        }} />
    </span>
  );
}
