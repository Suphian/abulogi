import { LoaderCircle } from "lucide-react";
import { useEffect, useEffectEvent, useLayoutEffect, useState } from "react";
import "maplibre-gl/dist/maplibre-gl.css";
import { IconButton } from "../button";
import { Icon } from "../icons";
import { Credits } from "./credits";
import css from "./map.module.css";
import { mapColors } from "./style";
import type { PinMapProps } from "./types";
import { useBasemap } from "./use-map";

function Contents({ lang, label, view, words, onMove, onFail, children }: PinMapProps) {
  const { container, map, failed } = useBasemap(lang, label, view.at, { zoom: view.zoom, picking: true });
  const [loaded, setLoaded] = useState(false);
  const [moving, setMoving] = useState(false);
  const report = useEffectEvent(onMove);
  const fail = useEffectEvent(onFail);

  useEffect(() => { if (failed) fail(); }, [failed]);

  useLayoutEffect(() => {
    if (!map) return;
    const observer = new ResizeObserver(() => map.resize());
    observer.observe(map.getContainer());
    return () => observer.disconnect();
  }, [map]);

  useEffect(() => {
    if (!map) return;
    // Zooming keeps the pin where it is.
    map.scrollZoom.enable({ around: "center" });
    map.touchZoomRotate.enable({ around: "center" });
    map.doubleClickZoom.disable();
    let tapped = -Infinity;
    const events = [
      map.on("move", event => {
        if (!event.originalEvent) return;
        const { lat, lng } = map.getCenter();
        report({ lat, lng });
      }),
      map.on("movestart", () => setMoving(true)),
      map.on("moveend", () => setMoving(false)),
      map.on("idle", () => setLoaded(true)),
      // A tap brings that spot under the pin. The second half of a double tap is not a new spot.
      map.on("click", ({ lngLat, originalEvent }) => {
        if (originalEvent.timeStamp - tapped > 400) map.easeTo({ center: lngLat, duration: 200 }, { originalEvent });
        tapped = originalEvent.timeStamp;
      }),
    ];
    return () => events.forEach(event => event.unsubscribe());
  }, [map]);

  useEffect(() => {
    map?.jumpTo({ center: view.at, zoom: view.zoom });
  }, [map, view]);

  return (
    <div role="group" aria-label={label} lang={lang} dir={lang === "ar" ? "rtl" : "ltr"} style={mapColors}
      className={css.picker} aria-busy={!loaded && !failed}>
      <div className={css.base} ref={container} />
      {map && (
        <span className={css.pin} data-moving={moving} aria-hidden="true">
          <svg viewBox="0 0 36 44" width="36" height="44" stroke="var(--map-paper)" strokeWidth="2">
            <path fill="var(--map-ink)" d="M18 42.5S4 27.6 4 16.4a14 14 0 0 1 28 0C32 27.6 18 42.5 18 42.5Z" />
            <circle cx="18" cy="16.5" r="5" fill="var(--map-paper)" stroke="none" />
          </svg>
        </span>
      )}
      {!loaded && !failed && <span className={css.loading} aria-hidden="true"><LoaderCircle className="ui-spinner" /></span>}
      {failed && <div role="status" className={css.notice}><span>{words.mapUnavailable}</span></div>}
      <div className={css.tools}>
        <div>{children}</div>
        {map && (
          <div className={css.controls}>
            <IconButton label={words.zoomIn} icon={<Icon name="zoomIn" />} onClick={() => map.zoomIn()} />
            <IconButton label={words.zoomOut} icon={<Icon name="zoomOut" />} onClick={() => map.zoomOut()} />
          </div>
        )}
      </div>
      <Credits lang={lang} />
    </div>
  );
}

/** Choose one spot: the pin stands still and the map moves under it, so a thumb never covers it. */
export default function PinMap(props: PinMapProps) {
  return <Contents key={props.lang} {...props} />;
}
