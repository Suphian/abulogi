import type { MapVehicle } from "./types";

const glass = "var(--map-window)";
const paint = "var(--map-body)";
const stripe = "var(--map-route)";

/** The front of each vehicle points up before rotation. */
export function Vehicle({ kind, angle }: { kind: MapVehicle["kind"]; angle: number }) {
  return (
    <svg aria-hidden="true" width="40" height="40" viewBox="-20 -20 40 40"
      fill={paint} stroke={glass} strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round">
      <g transform={`rotate(${angle})`}>
        {kind === "foot" ? (
          <>
            <path d="M-9 1Q-10-8-5-10M9 1Q10-8 5-10" strokeWidth="3" fill="none" />
            <rect x="-6.5" y="-17" width="13" height="9" rx="2" />
            <path d="M-3-12.5H3" stroke={stripe} />
            <ellipse rx="11" ry="6" cy="3" />
            <circle r="5" cy="2" fill={stripe} />
          </>
        ) : kind === "bicycle" ? (
          <>
            <path d="M0-18V-6M0 7V18" strokeWidth="3" />
            <path d="M-8-6Q0-10 8-6" strokeWidth="2.5" fill="none" />
            <ellipse rx="7" ry="4.5" />
            <circle r="4" cy="-1" fill={stripe} />
            <rect x="-5.5" y="6" width="11" height="8" rx="2" />
            <path d="M-2.5 10H2.5" stroke={stripe} />
          </>
        ) : kind === "motorbike" ? (
          <>
            <g fill={glass}>
              <rect x="-2.5" y="-18" width="5" height="11" rx="2.5" />
              <rect x="-2.5" y="8" width="5" height="10" rx="2.5" />
            </g>
            <path d="M-10-4 -5-8H5L10-4" strokeWidth="3" fill="none" />
            <path d="M-4-10Q0-15 4-10L5 5Q0 12-5 5Z" />
            <circle r="5.5" cy="-3" fill={stripe} />
            <rect x="-6" y="5" width="12" height="9" rx="2" />
            <path d="M-3 9H3" stroke={stripe} />
          </>
        ) : (
          <>
            <path d="M-11-5L-7-6M11-5L7-6" strokeWidth="2.5" />
            {kind === "van" ? (
              <>
                <path d="M-9 14V-12Q-9-18-4-18H4Q9-18 9-12V14Q9 18 6 18H-6Q-9 18-9 14Z" />
                <rect x="-6.5" y="-13" width="13" height="6.5" rx="1.5" fill={glass} />
              </>
            ) : (
              <>
                <rect x="-8" y="-16" width="16" height="32" rx="5" />
                <path d="M-6-8Q0-10 6-8L5-3H-5ZM-5 7H5L6 11Q0 13-6 11Z" fill={glass} />
                <rect x="-5" y="-2" width="10" height="8" rx="2" fill={stripe} stroke="none" />
                <path d="M-5-13H-3M3-13H5" stroke={stripe} />
                {kind === "taxi" && <rect x="-6.5" width="13" height="4" rx="1.5" />}
              </>
            )}
          </>
        )}
      </g>
    </svg>
  );
}
