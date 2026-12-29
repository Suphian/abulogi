"use client";

import Link from "next/link";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Notice } from "./status";
import type { Toast, ToastProviderProps, Tone } from "./types";

const ToastContext = createContext<Toast | null>(null);

export function useToast(): Toast {
  const notify = useContext(ToastContext);
  if (!notify) throw new Error("useToast requires ToastProvider");
  return notify;
}

type Entry = { message: ReactNode; tone: Tone; id: number; link?: Parameters<Toast>[2] };

function ToastItem({ entry, dismiss }: { entry: Entry; dismiss: (id: number) => void }) {
  const { id, link, message, tone } = entry;
  useEffect(() => {
    const close = () => dismiss(id);
    if (link?.signal.aborted) return close();
    const ms = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--duration-toast-ms"));
    let timer: number;
    // Keep a linked notice available when the person comes back to the tab.
    function schedule() {
      window.clearTimeout(timer);
      if (!link || document.visibilityState === "visible") timer = window.setTimeout(close, ms);
    }
    schedule();
    if (link) document.addEventListener("visibilitychange", schedule);
    link?.signal.addEventListener("abort", close);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", schedule);
      link?.signal.removeEventListener("abort", close);
    };
  }, [id, link, dismiss]);

  const notice = <Notice tone={tone} title={message} />;
  return link ? <Link href={link.href} onClick={() => dismiss(id)}>{notice}</Link> : notice;
}

export function ToastProvider({ children }: ToastProviderProps) {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [host, setHost] = useState<HTMLDialogElement | null>(null);
  const counter = useRef(0);
  const dismiss = useCallback((id: number) => setEntries(items => items.filter(item => item.id !== id)), []);
  const notify = useCallback<Toast>((message, tone = "info", link) => {
    // A modal makes the rest of the page inert, including its live regions.
    setHost(document.activeElement?.closest<HTMLDialogElement>("dialog[open]") ?? null);
    const entry = { message, tone, link, id: ++counter.current };
    // Replace earlier feedback for the same destination but keep other links tappable.
    setEntries(items => [entry, ...items.filter(item => item.link?.href !== link?.href)]);
  }, []);

  useEffect(() => {
    if (!host) return;
    const restore = () => setHost(null);
    host.addEventListener("close", restore);
    return () => host.removeEventListener("close", restore);
  }, [host]);

  const viewport = (
    <div className="ui-toast">
      {entries.map(entry => <ToastItem key={entry.id} entry={entry} dismiss={dismiss} />)}
    </div>
  );
  return (
    <ToastContext.Provider value={notify}>
      {children}
      {host ? createPortal(viewport, host) : viewport}
    </ToastContext.Provider>
  );
}
