"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Notice } from "./status";
import type { Toast, ToastProviderProps, Tone } from "./types";

const ToastContext = createContext<Toast | null>(null);

export function useToast(): Toast {
  const notify = useContext(ToastContext);
  if (!notify) throw new Error("useToast requires ToastProvider");
  return notify;
}

export function ToastProvider({ children }: ToastProviderProps) {
  const [toast, setToast] = useState<{ message: string; tone: Tone; id: number }>();
  const [host, setHost] = useState<HTMLDialogElement | null>(null);
  const counter = useRef(0);
  const notify = useCallback<Toast>((message, tone = "info") => {
    // A modal makes the rest of the page inert, including its live regions.
    setHost(document.activeElement?.closest<HTMLDialogElement>("dialog[open]") ?? null);
    setToast({ message, tone, id: ++counter.current });
  }, []);

  useEffect(() => {
    if (!host) return;
    const restore = () => setHost(null);
    host.addEventListener("close", restore);
    return () => host.removeEventListener("close", restore);
  }, [host]);

  useEffect(() => {
    if (!toast) return;
    const theme = getComputedStyle(document.documentElement);
    const ms = parseFloat(theme.getPropertyValue("--duration-toast-ms"));
    const timer = window.setTimeout(() => setToast(undefined), ms);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const viewport = (
    <div className="ui-toast">
      {toast && <Notice key={toast.id} tone={toast.tone} title={toast.message} />}
    </div>
  );
  return (
    <ToastContext.Provider value={notify}>
      {children}
      {host ? createPortal(viewport, host) : viewport}
    </ToastContext.Provider>
  );
}
