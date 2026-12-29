import {
  ArrowLeft, ArrowRight, Building2, Check, ChevronDown, CircleAlert, CirclePause,
  ClipboardList, Construction, Ellipsis, FileUp, Info, LoaderCircle, LogOut, Map as MapIcon,
  Mail, MapPin, MapPinned, MessagesSquare, Minus, Network, PersonStanding, RotateCcw, Tags, UsersRound, type LucideIcon,
} from "lucide-react";
import type { Variants } from "motion/react";
import { circle as Circle, g as Group, path as Path, rect as Rect } from "motion/react-m";
import type { ReactElement } from "react";

// Last frames are the resting drawing. A turn of a symmetric shape rests at 0.
type Frames = Partial<Record<
  "x" | "y" | "rotate" | "skewX" | "scale" | "scaleX" | "scaleY" | "opacity" | "pathLength" | "r",
  [number, number, ...number[]]
>>;

function once(frames: Frames, duration = 0.6, delay = 0): Variants {
  const rest = Object.fromEntries(Object.entries(frames).map(([key, values]) =>
    [key, key === "rotate" ? 0 : values[values.length - 1]],
  ));
  return {
    rest,
    play: { ...frames, transition: { duration, delay, ease: "easeInOut", repeat: 0 } },
  };
}

const draw = (delay = 0) => once({ pathLength: [0, 1], opacity: [0, 1] }, 0.4, delay);
const redraw = (delay: number) => once({ pathLength: [1, 0, 1], opacity: [1, 0, 1] }, 0.6, delay);
const tick = (delay: number) => once({
  pathLength: [0, 1], opacity: [0, 1], scale: [0.8, 1.12, 1],
}, 0.45, delay);
const pin = once({ y: [0, -3, 0] });
const handOrigin = { transformBox: "view-box", originX: "12px", originY: "12px" } as const;
const minute = <Path d="M12 6v6" variants={once({ rotate: [0, 360] }, 0.7)} style={handOrigin} />;
const warning = (delay = 0) => once({ rotate: [0, -14, 12, -6, 0] }, 0.6, delay);
const tray = <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />;
const plus = <Path d="M5 12h14 M12 5v14" variants={once({ rotate: [0, 180] })} />;
const parcelMotion = once({ y: [0, -1, 0.3, 0], rotate: [0, -6, 4, 0] }, 0.7);
const pop = once({ rotate: [0, 90], scale: [1, 1.2, 1] }, 0.5);

function parcel(outline: string) {
  return (
    <Group variants={parcelMotion}>
      <path d={outline} />
      <path d="M12 22V12 M3.29 7 12 12l8.71-5 M7.5 4.27l9 5.15" />
    </Group>
  );
}

const banknote = (
  <>
    <Circle cx="12" cy="12" r="2" variants={once({ scaleX: [1, 0.15, 1] }, 0.55)} />
    {[6, 18].map((x, i) => (
      <Path key={x} d={`M${x} 12h.01`} variants={once({ scale: [1, 1.7, 1] }, 0.4, 0.2 + i * 0.1)} />
    ))}
  </>
);

export const fallbackMotion = once({ scale: [1, 0.88, 1] }, 0.32);

// The keys are the public vocabulary. Only this catalog knows the artwork.
export const drawings = {
  // lucide-animated
  alerts: (
    <Group variants={once({ rotate: [0, -10, 10, -10, 0] })} style={{ originY: 0 }}>
      <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
      <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
    </Group>
  ),
  shipment: (
    <>
      <Path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" variants={draw()} />
      <Path d="m3.3 7 8.7 5 8.7-5" variants={draw()} />
      <Path d="M12 22V12" variants={draw()} />
    </>
  ),
  parcels: (
    <>
      <Path d="M2.97 12.92A2 2 0 0 0 2 14.63v3.24a2 2 0 0 0 .97 1.71l3 1.8a2 2 0 0 0 2.06 0L12 19v-5.5l-5-3-4.03 2.42Z m4.03 3.58 -4.74 -2.85 m4.74 2.85 5-3 m-5 3v5.17"
        variants={once({ x: [0, -1.5, 0], y: [0, 1.5, 0] })} />
      <Path d="M12 13.5V19l3.97 2.38a2 2 0 0 0 2.06 0l3-1.8a2 2 0 0 0 .97-1.71v-3.24a2 2 0 0 0-.97-1.71L17 10.5l-5 3Z m5 3-5-3 m5 3 4.74-2.85 M17 16.5v5.17"
        variants={once({ x: [0, 1.5, 0], y: [0, 1.5, 0] })} />
      <Path d="M7.97 4.42A2 2 0 0 0 7 6.13v4.37l5 3 5-3V6.13a2 2 0 0 0-.97-1.71l-3-1.8a2 2 0 0 0-2.06 0l-3 1.8Z M12 8 7.26 5.15 m4.74 2.85 4.74-2.85 M12 13.5V8"
        variants={once({ y: [0, -1.5, 0] })} />
    </>
  ),
  calendar: (
    <>
      <path d="M8 2v4 M16 2v4 M3 10h18" />
      <rect height="18" rx="2" width="18" x="3" y="4" />
      {[8, 12, 16, 8, 12, 16].map((x, i) => (
        <Circle key={i} cx={x} cy={i < 3 ? 14 : 18} r="1" fill="currentColor" stroke="none"
          variants={once({ opacity: [1, 0.3, 1] }, 0.4, i * 0.08)} />
      ))}
    </>
  ),
  reports: (
    <>
      <path d="M3 3v16a2 2 0 0 0 2 2h16" />
      <Path d="M8 17v-3" variants={redraw(0)} />
      <Path d="M13 17V9" variants={redraw(0.1)} />
      <Path d="M18 17V5" variants={redraw(0.2)} />
    </>
  ),
  read: (
    <>
      <Path d="M2 12 7 17L18 6" variants={tick(0)} />
      <Path d="M13 16L14.5 17.5L22 10" variants={tick(0.1)} />
    </>
  ),
  confirmed: (
    <>
      <circle cx="12" cy="12" r="10" />
      <Path d="m9 12 2 2 4-4" variants={draw()} />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="10" />
      {minute}
      <Path d="M12 12h4" variants={once({ rotate: [0, 45, 0] })} style={handOrigin} />
    </>
  ),
  download: (
    <>
      {tray}
      <Path d="M7 10l5 5 5-5 M12 15V3" variants={once({ y: [0, 2, -0.5, 0] })} />
    </>
  ),
  document: (
    <>
      <path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z M14 2v4a2 2 0 0 0 2 2h4" />
      <Path d="M10 9H8" variants={redraw(0)} />
      <Path d="M16 13H8" variants={redraw(0.1)} />
      <Path d="M16 17H8" variants={redraw(0.2)} />
    </>
  ),
  payout: (
    <>
      <path d="M11 15h2a2 2 0 1 0 0-4h-3c-.6 0-1.1.2-1.4.6L3 17" />
      <path d="m7 21 1.6-1.4c.3-.4.8-.6 1.4-.6h4c1.1 0 2.1-.4 2.8-1.2l4.6-4.4a2 2 0 0 0-2.75-2.91l-4.2 3.9" />
      <path d="m2 16 6 6" />
      <Circle cx="16" cy="9" r="2.9" variants={once({ opacity: [0, 1], y: [-7, 1, 0] })} />
      <Circle cx="6" cy="5" r="3" variants={once({ opacity: [0, 1], y: [-7, 1, 0] }, 0.6, 0.15)} />
    </>
  ),
  home: (
    <>
      <path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
      <Path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8" variants={draw()} />
    </>
  ),
  language: (
    <>
      {["M7 2h1", "M2 5h12", "m4 14 6-6 3-3", "m5 8 6 6", "m22 22-5-10-5 10", "M14 18h6"]
        .map((d, i) => <Path key={d} d={d} variants={draw(i * 0.07)} />)}
    </>
  ),
  locate: (
    <>
      <Group variants={once({ scale: [1, 0.85, 1.05, 1] }, 0.8)}>
        <path d="M2 12h3 M19 12h3 M12 2v3 M12 19v3" />
      </Group>
      <Circle cx="12" cy="12" r="7" variants={once({ r: [7, 1, 4.25, 3.5, 7.7, 7] }, 0.8)} />
    </>
  ),
  lock: (
    <>
      <circle cx="12" cy="16" r="1" />
      <rect height="12" rx="2" width="18" x="3" y="10" />
      <Path d="M7 10V7a5 5 0 0 1 10 0v3" variants={once({ pathLength: [1, 0.7, 1] })} />
    </>
  ),
  stopDone: (
    <Group variants={pin}>
      <path d="M19.43 12.935c.357-.967.57-1.955.57-2.935a8 8 0 0 0-16 0c0 4.993 5.539 10.193 7.399 11.799a1 1 0 0 0 1.202 0 32.197 32.197 0 0 0 .813-.728" />
      <circle cx="12" cy="10" r="3" />
      <Path d="m16 18 2 2 4-4" variants={draw(0.2)} />
    </Group>
  ),
  stop: (
    <Group variants={pin}>
      <path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0" />
      <Circle cx="12" cy="10" r="3" variants={draw(0.2)} />
    </Group>
  ),
  menu: (
    <>
      <Path d="M4 6h16" variants={once({ rotate: [0, 45, 0], y: [0, 6, 0] })} />
      <Path d="M4 12h16" variants={once({ opacity: [1, 0, 1] })} />
      <Path d="M4 18h16" variants={once({ rotate: [0, -45, 0], y: [0, -6, 0] })} />
    </>
  ),
  message: <Path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"
    variants={once({ scale: [1, 1.05, 1], rotate: [0, -7, 7, 0] })} />,
  call: <Path d="M13.832 16.568a1 1 0 0 0 1.213-.303l.355-.465A2 2 0 0 1 17 15h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2A18 18 0 0 1 2 4a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v3a2 2 0 0 1-.8 1.6l-.468.351a1 1 0 0 0-.292 1.233 14 14 0 0 0 6.392 6.384"
    variants={once({ rotate: [0, 20, -10, 10, 0], scale: [1, 1.1, 1] }, 0.8)} />,
  add: plus,
  zoomIn: plus,
  receipt: (
    <>
      <Path d="M12 17V7" variants={draw(0.3)} />
      <Path d="M16 8h-6a2 2 0 0 0 0 4h4a2 2 0 0 1 0 4H8" variants={draw()} />
      <path d="M4 3a1 1 0 0 1 1-1 1.3 1.3 0 0 1 .7.2l.933.6a1.3 1.3 0 0 0 1.4 0l.934-.6a1.3 1.3 0 0 1 1.4 0l.933.6a1.3 1.3 0 0 0 1.4 0l.933-.6a1.3 1.3 0 0 1 1.4 0l.934.6a1.3 1.3 0 0 0 1.4 0l.933-.6A1.3 1.3 0 0 1 19 2a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1 1.3 1.3 0 0 1-.7-.2l-.933-.6a1.3 1.3 0 0 0-1.4 0l-.934.6a1.3 1.3 0 0 1-1.4 0l-.933-.6a1.3 1.3 0 0 0-1.4 0l-.933.6a1.3 1.3 0 0 1-1.4 0l-.934-.6a1.3 1.3 0 0 0-1.4 0l-.933.6a1.3 1.3 0 0 1-.7.2 1 1 0 0 1-1-1z" />
    </>
  ),
  refresh: (
    <Group variants={once({ rotate: [0, 50, 0] })}>
      <path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8 M21 3v5h-5" />
      <path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16 M8 16H3v5" />
    </Group>
  ),
  route: (
    <>
      <Circle cx="6" cy="19" r="3" variants={draw()} />
      <Path d="M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15" variants={draw(0.15)} />
      <Circle cx="18" cy="5" r="3" variants={draw(0.4)} />
    </>
  ),
  search: (
    <Group variants={once({ x: [0, 0, -3, 0], y: [0, -4, 0, 0] }, 0.75)}>
      <circle cx="11" cy="11" r="8" />
      <path d="m21 21-4.3-4.3" />
    </Group>
  ),
  send: (
    <>
      <Group variants={once({ x: [0, 3, 0], y: [0, -3, 0], scale: [1, 0.8, 1] })}>
        <path d="M14.536 21.686a.5.5 0 0 0 .937-.024l6.5-19a.496.496 0 0 0-.635-.635l-19 6.5a.5.5 0 0 0-.024.937l7.93 3.18a2 2 0 0 1 1.112 1.11z" />
        <path d="m21.854 2.147-10.94 10.939" />
      </Group>
      <Path d="M -3 28 C -0.5 26.8 1.6 24.6 3.3 22 C 4.8 19.7 5.2 17.6 4.2 16.1 C 3.2 14.7 1.4 14.5 0.3 15.8 C -0.9 17.2 -0.6 19.4 1.2 20.4 C 3.4 21.5 6.4 19.4 9 15.8"
        strokeWidth="1" variants={once({ pathLength: [0, 1, 0], opacity: [0, 1, 0] })} />
    </>
  ),
  settings: (
    <Group variants={once({ rotate: [0, 180] }, 0.75)}>
      <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
      <circle cx="12" cy="12" r="3" />
    </Group>
  ),
  verified: (
    <>
      <path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" />
      <Path d="m9 12 2 2 4-4" variants={tick(0)} />
    </>
  ),
  truck: (
    <>
      {[8, 11, 14].map((y, i) => (
        <Path key={y} d={`M3 ${y}h${i === 1 ? 6 : 4}`} strokeWidth="1.5"
          variants={once({ x: [0, -6], opacity: [0, 0.7, 0] }, 0.45, i * 0.08)} />
      ))}
      <Group variants={once({ y: [0, -1, 0, -0.5, 0] }, 0.5)}>
        <path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2 M15 18H9" />
        <path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14" />
        {[7, 17].map(x => (
          <Group key={x} variants={once({ rotate: [0, 360] }, 0.5)}>
            <circle cx={x} cy="18" r="2" />
            <path strokeWidth="1" d={`M${x} 16.5v3 m-1.5-1.5h3`} />
          </Group>
        ))}
      </Group>
    </>
  ),
  undo: (
    <>
      <Path d="M3 7v6h6" variants={once({ x: [0, 2.1, 0], y: [0, -1.4, 0], rotate: [0, 12, 0] })} />
      <Path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13" variants={once({ pathLength: [1, 0.8, 1] })} />
    </>
  ),
  upload: (
    <>
      {tray}
      <Path d="M17 8l-5-5-5 5 M12 3v12" variants={once({ y: [0, -2, 0.5, 0] })} />
    </>
  ),
  user: (
    <>
      <Circle cx="12" cy="8" r="5" variants={draw()} />
      <Path d="M20 21a8 8 0 0 0-16 0" variants={draw(0.2)} />
    </>
  ),
  users: (
    <>
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <Path d="M22 21v-2a4 4 0 0 0-3-3.87 M16 3.13a4 4 0 0 1 0 7.75" variants={once({ x: [-6, 0.5, 0] })} />
    </>
  ),
  wallet: (
    <Group variants={once({ y: [0, -3, 0], rotate: [0, -4, 0] }, 0.55)}>
      <path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1 M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4" />
    </Group>
  ),
  close: (
    <>
      <Path d="M18 6 6 18" variants={draw()} />
      <Path d="m6 6 12 12" variants={draw(0.15)} />
    </>
  ),

  // animateicons
  cashReceived: (
    <>
      <path d="M11.748 18H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v4.875" />
      {banknote}
      <Path d="m16 19 2 2 4-4" variants={tick(0.15)} />
    </>
  ),
  cash: (
    <>
      <rect width="20" height="12" x="2" y="6" rx="2" />
      {banknote}
    </>
  ),
  bike: (
    <Group variants={once({ x: [0, 10, -10, 0], opacity: [1, 0, 0, 1] }, 0.8)}>
      <circle cx="5.5" cy="17.5" r="3.5" />
      <circle cx="18.5" cy="17.5" r="3.5" />
      <circle cx="12" cy="14" r="0.8" />
      <circle cx="15" cy="5" r="1" />
      <path d="M12 17.5V14l-3-3 4-3 2 3h2" />
    </Group>
  ),
  late: (
    <>
      {minute}
      <path d="M12 12L16 14 M21.25 8.2A10 10 0 1 0 16 21.16" />
      <Path d="M20 12v5 M20 21h.01" variants={warning(0.2)} />
    </>
  ),
  directions: <Path d="M3 11 22 2 13 21 11 13Z"
    variants={once({ rotate: [0, -16, 8, 0], scale: [1, 0.92, 1] }, 0.75)} />,
  parcelDelivered: (
    <>
      {parcel("M21 11.127V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.729l7 4a2 2 0 0 0 2 .001l1.32-.753")}
      <Path d="m16 17 2 2 4-4" variants={tick(0.15)} />
    </>
  ),
  parcelOpen: (
    <>
      <path d="M12 22v-9 M20 13v3.87a2.06 2.06 0 0 1-1.11 1.83l-6 3.08a1.93 1.93 0 0 1-1.78 0l-6-3.08A2.06 2.06 0 0 1 4 16.87V13" />
      <Path d="M15.17 2.21a1.67 1.67 0 0 1 1.63 0L21 4.57a1.93 1.93 0 0 1 0 3.36L8.82 14.79a1.655 1.655 0 0 1-1.64 0L3 12.43a1.93 1.93 0 0 1 0-3.36z"
        variants={once({ rotate: [0, -6, 4, -2, 0] }, 0.7)} />
      <Path d="M21 12.43a1.93 1.93 0 0 0 0-3.36L8.83 2.2a1.64 1.64 0 0 0-1.63 0L3 4.57a1.93 1.93 0 0 0 0 3.36l12.18 6.86a1.636 1.636 0 0 0 1.63 0z"
        variants={once({ rotate: [0, 6, -4, 2, 0] }, 0.7)} />
    </>
  ),
  newParcel: (
    <>
      {parcel("M21 10.535V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.729l7 4a2 2 0 0 0 2 .001l1.675-.955")}
      <Path d="M16 17h6 M19 14v6" variants={pop} />
    </>
  ),
  parcelSearch: (
    <>
      {parcel("M21 10.498V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.729l7 4a2 2 0 0 0 2 .001l.98-.559")}
      <Group variants={once({ x: [0, -1.4, -0.4, 0.7, 0], y: [0, 0.3, -1.3, -0.4, 0] }, 0.8)}>
        <path d="M20.27 18.27 22 20" />
        <circle cx="18.5" cy="16.5" r="2.5" />
      </Group>
    </>
  ),
  parcelProblem: (
    <>
      {parcel("M21 10.5V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.729l7 4a2 2 0 0 0 2 .001l.13-.074")}
      <Path d="M16.5 14.5l5 5 M16.5 19.5l5-5" variants={pop} />
    </>
  ),
  parcel: parcel("M11 21.73a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73z"),
  print: (
    <>
      <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
      <path d="M6 9V3a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v6" />
      <Rect x="6" y="14" width="12" height="8" rx="1" variants={once({ y: [0, -3, 0.6, 0] }, 0.7)} />
    </>
  ),
  roadClosed: (
    <>
      <Group variants={once({ opacity: [1, 0.45, 1] }, 0.7)}>
        <circle cx="6" cy="19" r="3" />
        <path d="M9 19h8.5c.4 0 .9-.1 1.3-.2 M5.2 5.2A3.5 3.53 0 0 0 6.5 12H12" />
        <path d="M21 15.3a3.5 3.5 0 0 0-3.3-3.3 M15 5h-4.3" />
        <circle cx="18" cy="5" r="3" />
      </Group>
      <Path d="m2 2 20 20" variants={draw(0.1)} />
    </>
  ),
  scan: (
    <Group variants={once({ scale: [1, 1.05, 1] })}>
      {[
        "M17 12v4a1 1 0 0 1-1 1h-4", "M17 3h2a2 2 0 0 1 2 2v2", "M17 8V7",
        "M21 17v2a2 2 0 0 1-2 2h-2", "M3 7V5a2 2 0 0 1 2-2h2", "M7 17h.01", "M7 21H5a2 2 0 0 1-2-2v-2",
      ].map((d, i) => (
        <Path key={d} d={d} variants={once({ y: [0, 2, 0], opacity: [1, 0.4, 1] }, 0.48, i * 0.05)} />
      ))}
      <Rect x="7" y="7" width="5" height="5" rx="1" variants={once({ scale: [1, 0.85, 1] })} />
    </Group>
  ),
  shop: (
    <>
      <Path d="M15 21v-5a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v5" style={{ originY: 1 }}
        variants={once({ scaleY: [1, 0.75, 1.03, 1] }, 0.5, 0.15)} />
      <Path d="M17.774 10.31a1.12 1.12 0 0 0-1.549 0 2.5 2.5 0 0 1-3.451 0 1.12 1.12 0 0 0-1.548 0 2.5 2.5 0 0 1-3.452 0 1.12 1.12 0 0 0-1.549 0 2.5 2.5 0 0 1-3.77-3.248l2.889-4.184A2 2 0 0 1 7 2h10a2 2 0 0 1 1.653.873l2.895 4.192a2.5 2.5 0 0 1-3.774 3.244"
        style={{ originY: 0 }} variants={once({ skewX: [0, 10, -8, 4, 0] }, 0.7)} />
      <path d="M4 10.95V19a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8.05" />
    </>
  ),
  warning: (
    <>
      <Path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"
        variants={once({ scale: [1, 1.07, 0.97, 1] })} />
      <Path d="M12 9v4 M12 17h.01" variants={warning()} />
    </>
  ),
  // The glass printed on boxes, drawn for this app. The crack tells it from a drink.
  fragile: (
    <Group variants={once({ rotate: [0, -8, 6, -3, 0] }, 0.7)}>
      <path d="M6.5 2.5h11V8a5.5 5.5 0 0 1-11 0Z M12 13.5v8 M7.5 21.5h9" />
      <Path d="m13 2.5-2.5 3.5 3 1.5-2 3" variants={redraw(0.2)} />
    </Group>
  ),
  hub: (
    <>
      <path d="M18 21V10a1 1 0 0 0-1-1H7a1 1 0 0 0-1 1v11" />
      <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 1.132-1.803l7.95-3.974a2 2 0 0 1 1.837 0l7.948 3.974A2 2 0 0 1 22 8z" />
      <Path d="M6 13h12 M6 17h12" variants={once({ y: [0, -3, 0.4, 0] }, 0.7)} />
    </>
  ),

  // Static Lucide artwork, with one shared press animation on the wrapper.
  checkpoint: { Icon: Construction },
  back: { Icon: ArrowLeft },
  forward: { Icon: ArrowRight },
  check: { Icon: Check },
  more: { Icon: Ellipsis },
  expand: { Icon: ChevronDown },
  loading: { Icon: LoaderCircle },
  info: { Icon: Info },
  error: { Icon: CircleAlert },
  onHold: { Icon: CirclePause },
  map: { Icon: MapIcon },
  zoomOut: { Icon: Minus },
  stops: { Icon: MapPinned },
  pin: { Icon: MapPin },
  streetView: { Icon: PersonStanding },
  office: { Icon: Building2 },
  rates: { Icon: Tags },
  exceptions: { Icon: ClipboardList },
  importReport: { Icon: FileUp },
  messages: { Icon: MessagesSquare },
  mail: { Icon: Mail },
  featureMap: { Icon: Network },
  reset: { Icon: RotateCcw },
  returns: { Icon: RotateCcw },
  switchUser: { Icon: UsersRound },
  signOut: { Icon: LogOut },
} satisfies Record<string, ReactElement | { Icon: LucideIcon }>;

export type IconName = keyof typeof drawings;
export const iconNames = Object.freeze(Object.keys(drawings) as IconName[]);

export const directional = new Set<IconName>([
  "route", "roadClosed", "truck", "bike", "directions", "send", "undo",
  "back", "forward", "reset", "returns", "signOut",
]);
