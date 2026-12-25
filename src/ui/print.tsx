import { clsx } from "clsx";
import { create } from "qrcode";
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

export function LabelSheet({ className, children }: LabelSheetProps) {
  return <div className={clsx("ui-label-sheet", className)}>{children}</div>;
}
