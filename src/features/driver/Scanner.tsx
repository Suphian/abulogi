import { useEffect, useEffectEvent, useRef, useState } from "react";
import { useLang } from "@/i18n";
import { Notice, PhotoPicker, Stack, Text } from "@/ui";
import { printedId, scanBars } from "./barcode";
import { words as w } from "./strings";

type Source = HTMLVideoElement | HTMLImageElement;
type Detector = { detect(source: Source): Promise<{ rawValue: string }[]> };

function labelReader() {
  const Reader = (window as Window & { BarcodeDetector?: new () => Detector }).BarcodeDetector;
  let detector: Detector | undefined;
  if (Reader) {
    try { detector = new Reader(); } catch { /* Use the printed bars. */ }
  }
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d", { willReadFrequently: true });
  return async (source: Source) => {
    if (detector) {
      try {
        const codes = await detector.detect(source);
        const id = codes.map(code => printedId(code.rawValue)).find(Boolean);
        if (id) return id;
      } catch { detector = undefined; }
    }
    // Read the linear barcode locally on devices without native QR support.
    const width = "videoWidth" in source ? source.videoWidth : source.naturalWidth;
    const height = "videoHeight" in source ? source.videoHeight : source.naturalHeight;
    if (!width || !height || !context) return;
    const scale = Math.min(1, 1600 / Math.max(width, height));
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    context.drawImage(source, 0, 0, canvas.width, canvas.height);
    return scanBars(context.getImageData(0, 0, canvas.width, canvas.height));
  };
}

function LiveCamera({ found }: { found: (id: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [failed, fail] = useState(false);
  const onRead = useEffectEvent(found);
  const { t } = useLang();
  useEffect(() => {
    let closed = false;
    let stream: MediaStream | undefined;
    let timer: number;
    const stop = () => stream?.getTracks().forEach(track => track.stop());
    async function start() {
      const read = labelReader();
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } } });
      if (closed || !video.current) return stop();
      const element = video.current;
      element.srcObject = stream;
      await element.play();
      async function poll() {
        if (closed) return;
        const id = document.hidden ? undefined : await read(element);
        if (closed) return;
        if (id) onRead(id);
        else timer = window.setTimeout(() => { poll().catch(unavailable); }, 220);
      }
      await poll();
    }
    function unavailable() {
      stop();
      if (!closed) fail(true);
    }
    start().catch(unavailable);
    return () => { closed = true; clearTimeout(timer); stop(); };
  }, []);
  return failed ? <Notice tone="warn" title={t(w.fallback)} /> : <Stack>
    <video ref={video} playsInline muted className="w-full" aria-label={t(w.camera)} />
    <Text>{t(w.aim)}</Text>
  </Stack>;
}

export function Scanner({ found }: { found: (id: string) => void }) {
  const { t } = useLang();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const upload = useRef<HTMLImageElement | null>(null);
  useEffect(() => () => { upload.current = null; }, []);

  async function scan(file: File) {
    const image = new Image();
    upload.current = image;
    setBusy(true);
    setError(false);
    const url = URL.createObjectURL(file);
    let id: string | undefined;
    try {
      image.src = url;
      await image.decode();
      id = await labelReader()(image);
    } catch { /* Report unreadable images just like an unreadable barcode. */ }
    finally { URL.revokeObjectURL(url); }
    if (upload.current !== image) return;
    setBusy(false);
    if (id) found(id);
    else setError(true);
  }

  return <Stack>
    {!busy && !error && <LiveCamera found={found} />}
    <PhotoPicker label={t(w.scanPhoto)} hint={t(w.photoHint)} busy={busy}
      error={error ? t(w.unreadable) : undefined} onFile={scan} />
  </Stack>;
}
