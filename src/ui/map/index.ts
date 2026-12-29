"use client";

import dynamic from "next/dynamic";
import type { LiveMapProps, PinMapProps } from "./types";

export const LiveMap = dynamic<LiveMapProps>(() => import("./live-map"), { ssr: false });
export const PinMap = dynamic<PinMapProps>(() => import("./pin-map"), { ssr: false });
export type { LiveMapProps, MapPoint, MapRoute, MapVehicle, PinMapProps } from "./types";
export type { LatLng } from "./geometry";
export { bounds, distance, headingAt, lineLength, pointAndHeadingAt, pointAt, splitLine } from "./geometry";
