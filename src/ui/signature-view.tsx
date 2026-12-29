import { SIGNATURE_HEIGHT, SIGNATURE_WIDTH } from "./signature-path";
import type { SignatureViewProps } from "./types";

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
