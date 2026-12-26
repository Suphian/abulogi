import type { ExpressionSpecification, StyleSpecification } from "maplibre-gl";
import type { CSSProperties } from "react";
import type { LiveMapProps } from "./types";

type Language = LiveMapProps["lang"];

// SVG and HTML inherit these from the same theme as the surrounding screen.
export const mapColors = {
  "--map-ground": "var(--color-map)",
  "--map-paper": "var(--color-surface)",
  "--map-ink": "var(--color-ink)",
  "--map-muted": "var(--color-muted)",
  "--map-edge": "var(--color-line)",
  "--map-route": "var(--color-moving)",
  "--map-halo": "color-mix(in srgb, var(--color-moving) 18%, transparent)",
  "--map-quiet": "var(--color-control-line)",
  "--map-window": "#30343b",
  "--map-body": "#ffffff",
  "--map-stale": "var(--color-warn)",
  "--map-warn": "var(--color-warn)",
  "--map-bad": "var(--color-bad)",
  "--map-soft": "color-mix(in srgb, var(--color-ink) 9%, transparent)",
  "--map-clear": "var(--color-clear)",
} as CSSProperties;

export function placeName(lang: Language): ExpressionSpecification {
  const primary: ExpressionSpecification = ["get", "name:" + lang];
  const other: ExpressionSpecification = ["get", lang === "ar" ? "name:en" : "name:ar"];
  return ["case", ["!=", ["coalesce", primary, ""], ""], primary, ["coalesce", other, ""]];
}

// OpenFreeMap's Positron source and glyph endpoint, with a small, neutral
// subset of the layers. WebGL needs resolved colors, not CSS custom properties.
export function baseStyle(lang: Language, theme: Pick<CSSStyleDeclaration, "getPropertyValue">): StyleSpecification {
  const token = (name: string) => theme.getPropertyValue("--color-" + name).trim();
  const ground = token("map"), road = token("road"), line = token("line");
  const label = {
    "text-field": placeName(lang),
    "text-font": ["Noto Sans Regular"],
    "text-letter-spacing": 0,
    "text-padding": 5,
  };
  const text = { "text-color": token("ink"), "text-halo-color": ground, "text-halo-width": 1.5 };
  const roads = { source: "openmaptiles", "source-layer": "transportation" };
  const roadWidth: ExpressionSpecification = [
    "interpolate", ["exponential", 1.4], ["zoom"], 9, 2.1, 14, 4.5, 18, 17.5,
  ];
  return {
    version: 8,
    transition: { duration: 0, delay: 0 },
    sources: { openmaptiles: { type: "vector", url: "https://tiles.openfreemap.org/planet" } },
    glyphs: "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf",
    layers: [
      { id: "ground", type: "background", paint: { "background-color": ground } },
      {
        id: "parks", type: "fill", source: "openmaptiles", "source-layer": "park",
        paint: { "fill-color": token("park") },
      },
      {
        id: "water", type: "fill", source: "openmaptiles", "source-layer": "water",
        paint: { "fill-color": token("water") },
      },
      {
        id: "buildings", type: "fill", source: "openmaptiles", "source-layer": "building", minzoom: 14,
        paint: { "fill-color": line, "fill-opacity": 0.65 },
      },
      {
        id: "road", type: "line", ...roads, filter: ["==", ["geometry-type"], "LineString"],
        paint: { "line-color": road, "line-width": roadWidth },
      },
      {
        id: "street", type: "symbol", source: "openmaptiles", "source-layer": "transportation_name",
        minzoom: 13, layout: { ...label, "symbol-placement": "line", "text-size": 13 }, paint: text,
      },
      {
        id: "place", type: "symbol", source: "openmaptiles", "source-layer": "place",
        filter: ["match", ["get", "class"], ["country", "state", "continent"], false, true],
        layout: {
          ...label, "symbol-sort-key": ["coalesce", ["get", "rank"], 100],
          "text-size": ["match", ["get", "class"], "city", 17, "town", 15, 13],
        },
        paint: text,
      },
    ],
  };
}
