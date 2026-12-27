import { clsx } from "clsx";
import { create } from "qrcode";
import { code39 } from "@/components/code39";
import { SIGNATURE_HEIGHT, SIGNATURE_WIDTH } from "./signature-path";
import type { LabelSheetProps, QrCodeProps, SignatureViewProps } from "./types";

export function SignatureView({ path, label }: SignatureViewProps) {
  return (
    <svg
      role="img"
      aria-label={label}
      className="ui-signature"
      viewBox={`0 0 ${SIGNATURE_WIDTH} ${SIGNATURE_HEIGHT}`}
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={path} />
    </svg>
  );
}

export function QrCode({ value, label }: QrCodeProps) {
  const { size, data } = create(value).modules;
  // Leave a quiet zone of four modules on every side for scanners.
  const extent = size + 8;
  let path = "";
  for (let i = 0; i < data.length; i++) {
    if (data[i]) path += `M${i % size} ${Math.floor(i / size)}h1v1h-1z`;
  }
  return (
    <svg
      role="img"
      aria-label={label}
      className="ui-qr"
      shapeRendering="crispEdges"
      viewBox={`-4 -4 ${extent} ${extent}`}
    >
      <rect x="-4" y="-4" width={extent} height={extent} fill="var(--color-surface)" />
      <path fill="currentColor" d={path} />
    </svg>
  );
}

/** Code 39 with 3:1 wide bars, one-module gaps and quiet zones at both ends. */
export function Barcode({ value, label }: { value: string; label: string }) {
  if (!value || [...value].some(char => char === "*" || !code39[char])) return null;
  let x = 12;
  let path = "";
  for (const symbol of "*" + value + "*") {
    for (const [index, mark] of [...code39[symbol]].entries()) {
      const width = mark === "w" ? 3 : 1;
      if (index % 2 === 0) path += `M${x} 2h${width}v26h-${width}z`;
      x += width;
    }
    x++;
  }
  const extent = x + 11;
  return <svg role="img" aria-label={label} className="ui-barcode" shapeRendering="crispEdges"
    viewBox={`0 0 ${extent} 30`} preserveAspectRatio="none">
    <rect width={extent} height="30" fill="var(--color-surface)" />
    <path fill="currentColor" d={path} />
  </svg>;
}

export function LabelSheet({ className, children }: LabelSheetProps) {
  return <div className={clsx("ui-label-sheet", className)}>{children}</div>;
}
