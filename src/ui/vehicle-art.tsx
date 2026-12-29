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

function Spokes({ x }: { x: number }) {
  return (
    <g transform={`translate(${x} 43)`} fill="none">
      <path d="M0-13V13M-13 0H13M-9-9 9 9M9-9-9 9" stroke="var(--color-muted)" strokeWidth="0.9" />
      <circle r="13" />
      <circle r="2" fill="currentColor" stroke="none" />
    </g>
  );
}

const glass = "var(--color-secondary)";
const body = "var(--color-selected)";

export function VehicleArt({ kind, label }: VehicleArtProps) {
  const car = kind === "car" || kind === "taxi";
  return (
    <svg role="img" aria-label={label} viewBox="0 0 144 64" width="144" height="64"
      className="ui-vehicle" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"
      strokeLinecap="round" fill={body}>
      <path d="M8 56h128" stroke="var(--color-line)" />
      {car && (
        <>
          <path d="M9 44v-9q0-5 5-6l16-3 15-10q4-3 12-3h22q5 0 10 4l17 12 20 4q8 2 8 8v5H10Z" />
          <path d="M39 27l12-9h12v9Zm29-9h12q4 0 8 4l8 6-28-1Z" fill={glass} />
          <path d="M65 28v14m33-10v7M53 32h5m15 0h5M10 36h8v-4m113 6h-8l-3-4" />
        </>
      )}
      {kind === "taxi" && (
        <>
          <rect x="59" y="4" width="20" height="9" rx="2.5" fill={glass} />
          <path d="M64 8.5h10" stroke="var(--color-surface)" />
        </>
      )}
      {kind === "van" && (
        <>
          <path d="M10 45V12q0-5 5-5h69q10 0 15 5l13 15 15 4q6 2 6 9v6H10Z" />
          <path d="M85 13h7q3 0 5 3l9 12H85Z" fill={glass} />
          <path d="M80 8v34m-10-1H18V14h52Zm-6-11h-4m26 3h5m41 4h-8l-2-5M10 28h4v10h-4" />
        </>
      )}
      {kind === "motorbike" && (
        <>
          <Wheel x={38} /><Wheel x={107} />
          <path d="m38 45 23-16 12 16Zm69 0L91 14h-8" fill="none" strokeWidth="3" />
          <path d="M30 25h33l14-6q10-3 16 5l-5 9-12 12H60L48 33H33Z" />
          <path d="M29 24h32l7 6H35Zm69-4h6v7h-5Z" fill={glass} />
          <rect x="25" y="8" width="26" height="16" rx="3" />
          <path d="M25 14h26m-15 2h4m20 29 7-11h12l-4 11m19-10q10-11 23-2M46 46h25" />
        </>
      )}
      {(car || kind === "van") && <><Wheel x={34} /><Wheel x={109} /></>}
      {kind === "bicycle" && (
        <>
          <Spokes x={46} /><Spokes x={101} />
          <path d="M46 43h24l-7-21ZM65 28l26-4M70 43l22-15M89 17l12 26" fill="none" strokeWidth="3" />
          <path d="M57 21h12M83 17h9q4 0 4 4M34 27h23M46 43 40 27" fill="none" />
          <rect x="31" y="10" width="26" height="16" rx="3" />
          <path d="M31 16h26m-15 2h4" />
        </>
      )}
      {kind === "foot" && (
        <>
          <path d="m66 38-5 9-9 7m17-16 8 8 1 10h5" fill="none" strokeWidth="3" />
          <path d="M63 39q-2-12 1-18 5-5 9 1 2 7 0 17Z" />
          <circle cx="70" cy="11" r="5.5" fill={glass} />
          <rect x="82" y="17" width="26" height="16" rx="3" />
          <path d="M82 23h26m-15 2h4" />
          <path d="m69 24 6 8h12" fill="none" strokeWidth="3" />
        </>
      )}
    </svg>
  );
}
