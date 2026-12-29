"use client";

import { clsx } from "clsx";
import { phoneText } from "./phone";

/** The one way to show a phone number: +970 59 900 0001, left to right, never split over two
 * lines, and copied without the spaces. An email or anything else is shown as it is. */
export function PhoneNumber({ value }: { value: string }) {
  const text = phoneText(value);
  const plain = text.replace(/ /g, "");
  return (
    <bdi className={clsx(text !== value && "ui-nowrap") || undefined} dir="ltr" onCopy={event => {
      // Leave a longer selection as the person chose it.
      if (String(window.getSelection()).replace(/\s/g, "") !== plain) return;
      event.clipboardData.setData("text/plain", plain);
      event.preventDefault();
    }}>{text}</bdi>
  );
}
