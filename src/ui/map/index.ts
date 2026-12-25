"use client";

import dynamic from "next/dynamic";
import type { LiveMapProps } from "./types";

export const LiveMap = dynamic<LiveMapProps>(() => import("./live-map"), { ssr: false });
export type { LiveMapProps, MapPoint, MapRoute, MapVehicle } from "./types";
export type { LatLng } from "./geometry";
export { bounds, distance, headingAt, lineLength, pointAndHeadingAt, pointAt, splitLine } from "./geometry";
