"use client";

import { useRef, useState, type PointerEvent } from "react";
import { Button } from "./button";
import { SignatureView } from "./signature-view";
import { appendStroke, SIGNATURE_HEIGHT, SIGNATURE_WIDTH, type Point } from "./signature-path";
import type { SignaturePadProps } from "./types";

function pointAt(event: PointerEvent<HTMLDivElement>): Point {
  const bounds = event.currentTarget.getBoundingClientRect();
  return {
    x: ((event.clientX - bounds.left) / bounds.width) * SIGNATURE_WIDTH,
    y: ((event.clientY - bounds.top) / bounds.height) * SIGNATURE_HEIGHT,
  };
}

export function SignaturePad({ value, onChange, label, clearLabel }: SignaturePadProps) {
  const stroke = useRef<{ id: number; points: Point[] } | null>(null);
  const [preview, setPreview] = useState<string | null>(null);

  function begin(event: PointerEvent<HTMLDivElement>) {
    if (stroke.current || event.button !== 0 || !event.isPrimary) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    stroke.current = { id: event.pointerId, points: [pointAt(event)] };
  }

  function draw(event: PointerEvent<HTMLDivElement>) {
    if (stroke.current?.id !== event.pointerId) return;
    stroke.current.points.push(pointAt(event));
    setPreview(appendStroke(value, stroke.current.points));
  }

  function cancel(event: PointerEvent<HTMLDivElement>) {
    if (stroke.current?.id !== event.pointerId) return;
    stroke.current = null;
    setPreview(null);
  }

  function finish(event: PointerEvent<HTMLDivElement>) {
    if (stroke.current?.id !== event.pointerId) return;
    stroke.current.points.push(pointAt(event));
    const path = appendStroke(value, stroke.current.points);
    cancel(event);
    if (path !== value) onChange(path);
  }

  return (
    <div className="ui-signature-pad">
      <div className="flex items-center justify-between gap-2">
        <span>{label}</span>
        <Button type="button" variant="quiet" disabled={!value} onClick={() => onChange("")}>
          {clearLabel}
        </Button>
      </div>
      <div
        className="ui-signature-area"
        onPointerDown={begin}
        onPointerMove={draw}
        onPointerUp={finish}
        onPointerCancel={cancel}
        onLostPointerCapture={cancel}
      >
        <SignatureView path={preview ?? value} label={label} />
      </div>
    </div>
  );
}
