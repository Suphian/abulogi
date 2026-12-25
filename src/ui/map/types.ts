import type { LatLng } from "./geometry";

export type MapRoute = {
  key: string;
  done: readonly LatLng[];
  ahead: readonly LatLng[];
  quiet?: boolean;
};

export type MapPoint = {
  key: string;
  at: LatLng;
  kind: "start" | "stop" | "end" | "place";
  state: "done" | "current" | "next";
  title?: string;
  detail?: string;
  tag?: string;
};

export type MapVehicle = {
  key: string;
  at: LatLng;
  kind: "car" | "van" | "motorbike";
  label: string;
  selected?: boolean;
  stale?: boolean;
};

export type LiveMapProps = {
  label: string;
  lang: "en" | "ar";
  routes: readonly MapRoute[];
  points: readonly MapPoint[];
  vehicles: readonly MapVehicle[];
  onVehicle?(key: string): void;
  onPoint?(key: string): void;
  focus: "all" | { vehicle: string };
  /** Space covered by panels, in CSS pixels. */
  inset?: { top: number; bottom: number; start: number; end: number };
  words: { zoomIn: string; zoomOut: string; recenter: string; mapUnavailable: string };
  className?: string;
};
