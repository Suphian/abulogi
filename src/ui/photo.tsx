"use client";

import Image from "next/image";
import { Camera } from "lucide-react";
import { useId, useRef, useState } from "react";
import { Button } from "./button";
import { Text } from "./text";
import "./photo.css";

export function PhotoPicker({ label, hint, busy, error, onFile, allowLibrary }: {
  label: string; hint: string; busy: boolean; error?: string; onFile(file: File): void; allowLibrary?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const id = useId();
  return (
    <div className="ui-photo-picker">
      <input ref={input} type="file" hidden accept="image/*" capture={allowLibrary ? undefined : "environment"}
        aria-label={label} aria-describedby={id} aria-invalid={!!error}
        onChange={event => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          if (file) onFile(file);
        }} />
      <Button variant="quiet" busy={busy} icon={<Camera />} onClick={() => input.current?.click()}
        aria-describedby={id}>{label}</Button>
      <div id={id}>
        <Text size="small" tone="muted">{hint}</Text>
        {error && <Text as="p" role="alert" tone="bad">{error}</Text>}
      </div>
    </div>
  );
}

export function Photo({ src, label, fallback, onOpen, count }: {
  src?: string | null; label: string; fallback: string; onOpen?: () => void; count?: number;
}) {
  const [failed, setFailed] = useState(false);
  const content = !failed && src
    ? <Image unoptimized src={src} width={1280} height={1280} alt={label} onError={() => setFailed(true)} />
    : src === null || failed ? <Text size="small" tone="muted">{fallback}</Text> : null;
  if (!onOpen) return <div className="ui-photo-view" aria-busy={src === undefined}>{content}</div>;
  return (
    <button type="button" className="ui-photo-thumb" aria-label={failed || src === null ? fallback : label} aria-haspopup="dialog"
      aria-busy={src === undefined} onClick={event => {
        event.currentTarget.focus({ preventScroll: true });
        onOpen();
      }}>
      {content}
      {count && count > 1 && <span className="ui-photo-count">{count}</span>}
    </button>
  );
}
