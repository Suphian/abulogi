import type { ReactNode } from "react";
import type { VehicleShape } from "../types";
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
  /** "area" is a town or a neighbourhood: a soft disc, never a pin on a door. */
  kind: "start" | "stop" | "end" | "place" | "area";
  /** Omit for a location without route progress. */
  state?: "done" | "current" | "next";
  title?: string;
  detail?: string;
  tag?: string;
  /** How many things wait here. Draws a counter in place of the route dot,
   * and plays one short pulse when the counter or its marks change. */
  count?: number;
  icon?: "shop" | "user" | "parcel" | "home";
  /** Trouble gets a mark and a word in detail, not only a color. */
  alert?: "warn" | "bad";
  /** Something here has nobody assigned: a dashed edge. */
  open?: boolean;
  selected?: boolean;
  quiet?: boolean;
};

export type MapVehicle = {
  key: string;
  at: LatLng;
  kind: VehicleShape;
  label: string;
  /** Shown beside the name: how fresh the position is, in a word or two. */
  tag?: string;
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
  /** Keep the camera where it is while markers come, go and move. It fits
   * again when this value changes, or when someone presses recenter. */
  steady?: string;
  /** A quiet line beside the credits, such as "Positions are simulated". */
  note?: string;
  /** Space covered by panels, in CSS pixels. */
  inset?: { top: number; bottom: number; start: number; end: number };
  words: { zoomIn: string; zoomOut: string; recenter: string; mapUnavailable: string };
  className?: string;
};

export type PinMapProps = {
  lang: LiveMapProps["lang"];
  label: string;
  /** Pass a new object to take the map somewhere. Zoom 14 shows a town, 16 a few streets. */
  view: { at: LatLng; zoom: number };
  /** The person moved the map, so the pin now stands here. */
  onMove(at: LatLng): void;
  /** No map can be drawn. Offer another way to choose. */
  onFail(): void;
  /** A button over the map, such as "Use my location". It works without the map too. */
  children?: ReactNode;
  words: Pick<LiveMapProps["words"], "zoomIn" | "zoomOut" | "mapUnavailable">;
};
