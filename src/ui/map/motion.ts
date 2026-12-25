import { useEffect, useRef, useState } from "react";
import { distance, heading, headingAt, interpolate, lineLength, splitLine, type LatLng } from "./geometry";
import type { MapRoute, MapVehicle } from "./types";

// Prefer the matching run. When keys are independent, use the closest line.
export function routeHeading(vehicle: MapVehicle, routes: readonly MapRoute[]) {
  const match = routes.find(route => route.key === vehicle.key);
  let angle = 0, nearest = Infinity;
  for (const route of match ? [match] : routes) {
    const { done, ahead } = splitLine([...route.done, ...route.ahead], vehicle.at);
    if (!ahead.length) continue;
    const gap = distance(vehicle.at, ahead[0]);
    if (gap < nearest) {
      nearest = gap;
      angle = lineLength(ahead) ? headingAt(ahead, 0) : headingAt(done, 1);
    }
  }
  return angle;
}

type Pose = { at: LatLng; angle: number };
type Glide = { from: LatLng; to: LatLng; angle: number; start: number };
const duration = 850;

function pose(glide: Glide, now: number): Pose {
  const share = (now - glide.start) / duration;
  return { at: interpolate(glide.from, glide.to, share), angle: glide.angle };
}

/** Keep the same clock through unrelated rerenders. A new fix interrupts
 * a glide at its displayed position, even when updates arrive in a burst. */
export function useVehicles(vehicles: readonly MapVehicle[], routes: readonly MapRoute[]) {
  const glides = useRef(new Map<string, Glide>());
  const [poses, setPoses] = useState(new Map<string, Pose>());
  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const now = performance.now();
    const next = new Map<string, Glide>();
    for (const vehicle of vehicles) {
      const { key, at } = vehicle;
      const last = glides.current.get(key);
      if (last && last.to.lat === at.lat && last.to.lng === at.lng) {
        next.set(key, last);
        continue;
      }
      const from = last ? pose(last, now).at : at;
      const angle = last ? heading(from, at) : routeHeading(vehicle, routes);
      next.set(key, { from, to: at, angle, start: last ? now : now - duration });
    }
    glides.current = next;
    let frame: number;
    function tick() {
      const time = performance.now();
      let moving = false;
      const current = new Map<string, Pose>();
      for (const [key, glide] of next) {
        if (media.matches) glide.start = time - duration;
        moving ||= time - glide.start < duration;
        current.set(key, pose(glide, time));
      }
      setPoses(current);
      if (moving) frame = requestAnimationFrame(tick);
    }
    function onPreferenceChange() {
      cancelAnimationFrame(frame);
      tick();
    }
    media.addEventListener("change", onPreferenceChange);
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      media.removeEventListener("change", onPreferenceChange);
    };
  }, [vehicles, routes]);

  return vehicles.map(vehicle => ({
    ...vehicle, ...(poses.get(vehicle.key) ?? { angle: routeHeading(vehicle, routes) }),
  }));
}
