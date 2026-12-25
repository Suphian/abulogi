import type { ExpressionSpecification, StyleSpecification } from "maplibre-gl";
import type { CSSProperties } from "react";
import type { LiveMapProps } from "./types";

type Language = LiveMapProps["lang"];

// SVG and HTML inherit these from the same theme as the surrounding screen.
export const mapColors = {
  "--map-ground": "var(--color-canvas)",
  "--map-paper": "var(--color-surface)",
  "--map-ink": "var(--color-ink)",
  "--map-muted": "var(--color-muted)",
  "--map-edge": "var(--color-line)",
  "--map-route": "var(--color-accent)",
  "--map-halo": "var(--color-accent-soft)",
  "--map-quiet": "var(--color-control-line)",
  "--map-window": "var(--color-ink)",
  "--map-body": "var(--color-surface)",
  "--map-stale": "var(--color-warn)",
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
  const ground = token("canvas"), paper = token("surface"), line = token("line");
  const label = {
    "text-field": placeName(lang),
    "text-font": ["Noto Sans Regular"],
    "text-letter-spacing": 0,
    "text-padding": 5,
  };
  const text = { "text-color": token("muted"), "text-halo-color": paper, "text-halo-width": 1.5 };
  const roads = { source: "openmaptiles", "source-layer": "transportation" };
  const roadWidth = (extra: number): ExpressionSpecification => [
    "interpolate", ["exponential", 1.4], ["zoom"], 9, 0.6 + extra, 14, 3 + extra, 18, 16 + extra,
  ];
  return {
    version: 8,
    sources: { openmaptiles: { type: "vector", url: "https://tiles.openfreemap.org/planet" } },
    glyphs: "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf",
    layers: [
      { id: "ground", type: "background", paint: { "background-color": ground } },
      {
        id: "parks", type: "fill", source: "openmaptiles", "source-layer": "park",
        paint: { "fill-color": token("good-soft") },
      },
      {
        id: "water", type: "fill", source: "openmaptiles", "source-layer": "water",
        paint: { "fill-color": token("accent-soft") },
      },
      {
        id: "buildings", type: "fill", source: "openmaptiles", "source-layer": "building", minzoom: 14,
        paint: { "fill-color": line, "fill-opacity": 0.65 },
      },
      {
        id: "road-edge", type: "line", ...roads, filter: ["==", ["geometry-type"], "LineString"],
        paint: { "line-color": line, "line-width": roadWidth(2) },
      },
      {
        id: "road", type: "line", ...roads, filter: ["==", ["geometry-type"], "LineString"],
        paint: { "line-color": paper, "line-width": roadWidth(0) },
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
