import type { VehicleArtProps } from "./types";

function Wheel({ x }: { x: number }) {
  return (
    <g transform={`translate(${x} 45)`}>
      <circle r="10" fill="var(--color-surface)" />
      <circle r="6.5" stroke="var(--color-muted)" />
      <circle r="2" fill="currentColor" stroke="none" />
    </g>
  );
}

const glass = "var(--color-secondary)";
const body = "var(--color-selected)";

export function VehicleArt({ kind, label }: VehicleArtProps) {
  const bike = kind === "motorbike";
  return (
    <svg role="img" aria-label={label} viewBox="0 0 144 64" width="144" height="64"
      className="ui-vehicle" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"
      strokeLinecap="round" fill={body}>
      <path d="M8 56h128" stroke="var(--color-line)" />
      {kind === "car" && (
        <>
          <path d="M9 44v-9q0-5 5-6l16-3 15-10q4-3 12-3h22q5 0 10 4l17 12 20 4q8 2 8 8v5H10Z" />
          <path d="M39 27l12-9h12v9Zm29-9h12q4 0 8 4l8 6-28-1Z" fill={glass} />
          <path d="M65 28v14m33-10v7M53 32h5m15 0h5M10 36h8v-4m113 6h-8l-3-4" />
        </>
      )}
      {kind === "van" && (
        <>
          <path d="M10 45V12q0-5 5-5h69q10 0 15 5l13 15 15 4q6 2 6 9v6H10Z" />
          <path d="M85 13h7q3 0 5 3l9 12H85Z" fill={glass} />
          <path d="M80 8v34m-10-1H18V14h52Zm-6-11h-4m26 3h5m41 4h-8l-2-5M10 28h4v10h-4" />
        </>
      )}
      {bike && (
        <>
          <Wheel x={38} /><Wheel x={107} />
          <path d="m38 45 23-16 12 16Zm69 0L91 14h-8" fill="none" strokeWidth="3" />
          <path d="M30 25h33l14-6q10-3 16 5l-5 9-12 12H60L48 33H33Z" />
          <path d="M29 24h32l7 6H35Zm69-4h6v7h-5Z" fill={glass} />
          <rect x="25" y="8" width="26" height="16" rx="3" />
          <path d="M25 14h26m-15 2h4m20 29 7-11h12l-4 11m19-10q10-11 23-2M46 46h25" />
        </>
      )}
      {!bike && <><Wheel x={34} /><Wheel x={109} /></>}
    </svg>
  );
}
