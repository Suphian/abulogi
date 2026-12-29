import type { CSSProperties } from "react";
import css from "./map.module.css";
import { strings } from "./strings";
import type { LiveMapProps } from "./types";

/** The licences ask for these on every map. */
export function Credits({ lang, style }: { lang: LiveMapProps["lang"]; style?: CSSProperties }) {
  return (
    <div className={css.credit} style={style}>
      <a href="https://openfreemap.org/" dir="ltr">{strings.tiles[lang]}</a>
      <a href="https://openmaptiles.org/" dir="ltr">{strings.schema[lang]}</a>
      <a href="https://www.openstreetmap.org/copyright">{strings.osm[lang]}</a>
    </div>
  );
}
