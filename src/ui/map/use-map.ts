import { useEffect, useEffectEvent, useLayoutEffect, useReducer, useRef, useState } from "react";
import type { Map as MapLibreMap, Tile } from "maplibre-gl";
import type { LatLng } from "./geometry";
import { strings } from "./strings";
import { baseStyle } from "./style";
import type { LiveMapProps } from "./types";
import { diagram, frameFor, margin, type Extent } from "./view";

/** picking: one finger moves the map, and a lost tile does not take away a map someone is using. */
export function useBasemap(lang: LiveMapProps["lang"], label: string, center: LatLng,
  { zoom = 13, picking = false } = {}) {
  const container = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<MapLibreMap | "failed" | null>(null);
  const failed = status === "failed";
  const map = status === "failed" ? null : status;
  const initial = useEffectEvent(() => ({ center, zoom, cooperativeGestures: !picking }));
  const matters = useEffectEvent((event: object) => !picking || !("tile" in event));

  useEffect(() => {
    const element = container.current;
    if (!element || failed) return;
    let disposed = false;
    let instance: MapLibreMap | undefined;
    const scheme = window.matchMedia("(prefers-color-scheme: dark)");
    function repaint() {
      if (!disposed && instance && element) {
        // Diff the paint properties in place, preserving the camera and loaded tiles.
        instance.setStyle(baseStyle(lang, getComputedStyle(element)), { diff: true });
      }
    }
    const observer = new MutationObserver(repaint);
    function fail() {
      if (!disposed) setStatus("failed");
    }
    const timeout = window.setTimeout(fail, 15_000);
    async function start(container: HTMLDivElement) {
      const gl = await import("maplibre-gl");
      if (disposed) return;
      // v6 ships a separate module worker. Give Turbopack a static asset URL
      // so MapLibre doesn't look for its sibling next to a Next.js chunk.
      gl.setWorkerUrl(new URL("../../../node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).href);
      instance = new gl.Map({
        container, style: baseStyle(lang, getComputedStyle(container)),
        ...initial(), dragRotate: false, touchPitch: false, maxPitch: 0,
        attributionControl: false, renderWorldCopies: false, trackResize: false,
        locale: {
          "CooperativeGesturesHandler.WindowsHelpText": strings.scroll[lang],
          "CooperativeGesturesHandler.MacHelpText": strings.mac[lang],
          "CooperativeGesturesHandler.MobileHelpText": strings.touch[lang],
        },
      });
      instance.on("error", event => { if (matters(event)) fail(); });
      observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
      scheme.addEventListener("change", repaint);
      instance.on("webglcontextlost", fail);
      // A missing vector tile (HTTP 404) is reported as loaded but empty.
      // Don't discard a good map for a single missing tile at the edge.
      let receivedTile = false;
      instance.on("sourcedata", event => {
        const tile: Tile | undefined = event.tile;
        if (tile?.latestRawTileData?.byteLength) receivedTile = true;
      });
      instance.once("load", () => {
        clearTimeout(timeout);
        if (!receivedTile) fail();
      });
      instance.touchZoomRotate.disableRotation();
      instance.keyboard.disableRotation();
      // This API is global. MapLibre 6 also has a built-in shaper if the
      // local plugin cannot be fetched, and re-registers it for new workers.
      if (gl.getRTLTextPluginStatus() === "unavailable") {
        void gl.setRTLTextPlugin("/map/rtl.mjs", false).catch(() => {});
      }
      setStatus(instance);
    }
    void start(element).catch(fail);
    return () => {
      disposed = true;
      observer.disconnect();
      scheme.removeEventListener("change", repaint);
      clearTimeout(timeout);
      instance?.remove();
    };
  }, [lang, failed]);

  useEffect(() => {
    map?.getCanvas().setAttribute("aria-label", label);
  }, [map, label]);
  return { container, map, failed };
}

export function useMap(props: LiveMapProps, box: Extent, vehicle?: LatLng) {
  const { lang, label, focus, steady } = props;
  // A steady map frames what it first showed. Later markers do not move it.
  const [held, setHeld] = useState({ key: steady, box });
  if (held.key !== steady) setHeld({ key: steady, box });
  const { north, south, west, east } = steady === undefined ? box : held.key === steady ? held.box : box;
  const { container, map, failed } = useBasemap(lang, label,
    vehicle ?? { lat: (north + south) / 2, lng: (east + west) / 2 });
  const [size, setSize] = useState({ width: 360, height: 400 });
  const frame = frameFor(size, props, !!map, failed);
  const { x, y, width, height } = frame;
  const target = focus === "all" ? null : focus.vehicle;
  const [paused, setPaused] = useState<{ target: string | null } | null>(null);
  if (paused && paused.target !== target) setPaused(null);

  useLayoutEffect(() => {
    const element = container.current!;
    function measure() {
      setSize({ width: element.clientWidth, height: element.clientHeight });
      map?.resize();
    }
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    measure();
    return () => observer.disconnect();
  }, [container, map]);

  // Project again whenever MapLibre changes its camera, including inertia.
  const [, redraw] = useReducer(n => n + 1, 0);
  useLayoutEffect(() => {
    if (!map) return;
    const move = map.on("move", () => redraw());
    const start = map.on("movestart", event => {
      if (event.originalEvent) setPaused({ target });
    });
    return () => {
      move.unsubscribe();
      start.unsubscribe();
    };
  }, [map, target]);

  const lat = vehicle?.lat, lng = vehicle?.lng;
  // A town by itself needs more of the map around it than an address does.
  const near = props.points.some(point => point.kind === "area") ? 13 : 15;
  const offset: [number, number] = [x + (width - size.width) / 2, y + (height - size.height) / 2];
  useLayoutEffect(() => {
    if (!map || paused || !size.width || !size.height) return;
    if ((lat !== undefined && lng !== undefined) || (west === east && south === north)) {
      map.easeTo({
        center: [lng ?? west, lat ?? south], zoom: lat === undefined ? near : 15, duration: 0,
        offset: [x + (width - size.width) / 2, y + (height - size.height) / 2],
      });
    } else {
      const dx = Math.min(margin, width / 3), dy = Math.min(margin, height / 3);
      map.fitBounds([west, south, east, north], {
        animate: false, maxZoom: 16,
        padding: {
          top: y + dy, bottom: size.height - y - height + dy,
          left: x + dx, right: size.width - x - width + dx,
        },
      });
    }
  }, [map, paused, size, x, y, width, height, lat, lng, near, north, south, east, west]);

  function zoom(delta: number) {
    if (!map) return;
    setPaused({ target });
    map.zoomTo(map.getZoom() + delta, { duration: 0, offset });
  }
  function recenter() {
    map?.getCanvas().focus({ preventScroll: true });
    setHeld({ key: steady, box });
    setPaused(null);
  }
  function reveal(at: LatLng) {
    if (!map) return;
    const p = map.project(at);
    if (p.x < x + 22 || p.x > x + width - 22 || p.y < y + 22 || p.y > y + height - 22) {
      setPaused({ target });
      map.easeTo({ center: at, offset, duration: 0 });
    }
  }
  const project = map ? (at: LatLng) => map.project(at) : diagram(frame, { north, south, west, east });
  // Something new is outside the held view: offer the way back to everything.
  const drifted = steady !== undefined && (box.north > north || box.south < south || box.east > east || box.west < west);
  return {
    container, failed, project, frame, zoom, reveal,
    live: !!map, paused: !!paused || drifted, recenter,
  };
}
