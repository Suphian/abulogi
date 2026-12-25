import { clsx } from "clsx";
import { Icon } from "../icons";
import "maplibre-gl/dist/maplibre-gl.css";
import { IconButton } from "../button";
import type { LatLng } from "./geometry";
import { useVehicles } from "./motion";
import { closestEdge, positions, tags } from "./placement";
import { strings } from "./strings";
import { mapColors } from "./style";
import type { LiveMapProps, MapPoint, MapRoute } from "./types";
import { useMap } from "./use-map";
import { Vehicle } from "./vehicle";
import { extent, type Frame, type Pixel } from "./view";
import css from "./map.module.css";

function Route({ route, project }: { route: MapRoute; project(at: LatLng): Pixel }) {
  function line(coords: readonly LatLng[], dashed: boolean) {
    if (coords.length < 2) return null;
    const points = coords.map(at => {
      const { x, y } = project(at);
      return `${x},${y}`;
    }).join(" ");
    return (
      <g strokeDasharray={dashed ? ".1 8" : undefined}>
        <polyline points={points} stroke="var(--map-ground)" strokeWidth="5" />
        <polyline points={points} strokeWidth={route.quiet ? 2.5 : 3.5} />
      </g>
    );
  }
  return (
    <g stroke={route.quiet ? "var(--map-quiet)" : "var(--map-route)"} opacity={route.quiet ? 0.7 : 1}>
      {line(route.ahead, true)}
      {line(route.done, false)}
    </g>
  );
}

function location({ x, y }: Pixel) {
  return { transform: `translate(${x - 22}px, ${y - 22}px)` };
}

function Caption({ point, tag, box, anchor, dir }: {
  point: MapPoint; tag: string; box: Frame; anchor: Pixel; dir: "rtl" | "ltr";
}) {
  const x = (anchor.x - box.x) / box.width;
  const position = dir === "rtl" ? 1 - x : x;
  return (
    <span className={css.caption} data-compact={box.height === 22} style={{
      width: box.width, height: box.height,
      textAlign: position < .3 ? "start" : position > .7 ? "end" : "center",
      transform: `translate(${box.x - anchor.x + 22}px, ${box.y - anchor.y + 22}px)`,
    }}>
      <strong>{point.tag || point.title || tag}</strong>
      {point.tag && point.title && <bdi>{point.title}</bdi>}
      {point.detail && <bdi className={css.detail}>{point.detail}</bdi>}
    </span>
  );
}

function MapContents(props: LiveMapProps) {
  const { lang, routes, points, focus, label, inset, words, onPoint, onVehicle } = props;
  const dir = lang === "ar" ? "rtl" : "ltr";
  const moving = useVehicles(props.vehicles, routes);
  const followed = focus === "all" ? undefined : moving.find(v => v.key === focus.vehicle);
  // Place the followed vehicle first so another vehicle at the same address
  // cannot push it away from the camera's centre.
  const vehicles = followed ? [followed, ...moving.filter(v => v !== followed)] : moving;
  const box = extent({ routes, points, vehicles });
  const { container, failed, project, frame, live, paused, recenter, zoom, reveal } =
    useMap(props, box ?? { west: 0, east: 0, north: 0, south: 0 }, followed?.at);
  const anchors = [...vehicles, ...points].map(marker => project(marker.at));
  const pixels = positions(anchors, frame);
  const captions = tags(pixels, [
    ...vehicles.map(() => false),
    ...points.map(p => p.kind === "start" || p.kind === "end" || (p.kind === "place" && !!p.tag)),
  ], frame, [
    ...vehicles.map(() => 0),
    ...points.map(p => 22 + (p.tag && p.title ? 20 : 0) + (p.detail ? 20 : 0)),
  ]);
  const edges = { insetInlineStart: inset?.start ?? 0, insetInlineEnd: inset?.end ?? 0 };

  return (
    <div role="group" aria-label={label} lang={lang} dir={dir} style={mapColors}
      className={clsx(css.root, props.className)}>
      <div className={css.base} ref={container} />
      <div className={css.overlay} dir="ltr">
        <svg className={css.drawing} aria-hidden="true" width="100%" height="100%" fill="none"
          strokeLinecap="round" strokeLinejoin="round">
          {captions.map((caption, i) => {
            if (!caption) return null;
            const { x, y } = closestEdge(pixels[i], caption);
            if (caption.height === 22 && x === pixels[i].x && Math.abs(y - pixels[i].y) <= 24) return null;
            return <line key={i} x1={pixels[i].x} y1={pixels[i].y} x2={x} y2={y}
              stroke="var(--map-quiet)" strokeWidth="1.5" />;
          })}
          {[...routes].sort((a, b) => Number(!!b.quiet) - Number(!!a.quiet)).map(route =>
            <Route key={route.key} route={route} project={project} />)}
          {pixels.map(({ x, y }, i) => {
            const actual = anchors[i];
            if (actual.x === x && actual.y === y) return null;
            return (
              <g key={i} stroke="var(--map-muted)" strokeWidth="1.5">
                <line x1={actual.x} y1={actual.y} x2={x} y2={y} />
                <circle cx={actual.x} cy={actual.y} r="2" fill="var(--map-paper)" />
              </g>
            );
          })}
        </svg>
        {points.map((point, i) => {
          const index = vehicles.length + i, anchor = pixels[index], caption = captions[index];
          const tag = point.tag || strings[point.kind][lang];
          const name = [tag, point.title, point.detail, strings[point.state][lang]]
            .filter(Boolean).join(" · ");
          return (
            <button type="button" key={point.key} className={css.marker} dir={dir}
              style={location(anchor)} data-state={point.state} aria-label={name} title={name}
              aria-current={point.state === "current" ? "location" : undefined}
              onFocus={event => { if (event.currentTarget.matches(":focus-visible")) reveal(point.at); }}
              onClick={() => onPoint?.(point.key)}>
              <span className={css.dot} aria-hidden="true">
                {point.state === "done" && <Icon name="check" size={11} />}
              </span>
              {caption && <Caption point={point} tag={tag} box={caption} anchor={anchor} dir={dir} />}
            </button>
          );
        })}
        {vehicles.map((vehicle, i) => {
          const name = vehicle.stale ? `${vehicle.label} · ${strings.stale[lang]}` : vehicle.label;
          return (
            <button type="button" key={vehicle.key} className={clsx(css.marker, css.vehicle)}
              dir={dir} style={location(pixels[i])} aria-label={name} title={name}
              aria-pressed={vehicle.selected} data-stale={vehicle.stale}
              onFocus={event => { if (event.currentTarget.matches(":focus-visible")) reveal(vehicle.at); }}
              onClick={() => onVehicle?.(vehicle.key)}>
              <Vehicle kind={vehicle.kind} angle={vehicle.angle} />
              {vehicle.stale && <span className={css.clock}><Icon name="clock" size={18} /></span>}
            </button>
          );
        })}
      </div>
      {failed && (
        <div role="status" className={css.notice} style={{ ...edges, insetBlockStart: inset?.top ?? 0 }}>
          <span>{words.mapUnavailable}</span>
        </div>
      )}
      {live && (
        <div className={css.controls} style={{
          insetInlineEnd: (inset?.end ?? 0) + 6, insetBlockEnd: (inset?.bottom ?? 0) + 50,
        }}>
          {paused && (
            <IconButton label={words.recenter} icon={<Icon name="locate" />} onClick={recenter} />
          )}
          <IconButton label={words.zoomIn} icon={<Icon name="zoomIn" />} onClick={() => zoom(1)} />
          <IconButton label={words.zoomOut} icon={<Icon name="zoomOut" />} onClick={() => zoom(-1)} />
        </div>
      )}
      <div className={css.credit} style={{ ...edges, insetBlockEnd: inset?.bottom ?? 0 }}>
        <a href="https://openfreemap.org/" dir="ltr">{strings.tiles[lang]}</a>
        <a href="https://openmaptiles.org/" dir="ltr">{strings.schema[lang]}</a>
        <a href="https://www.openstreetmap.org/copyright">{strings.osm[lang]}</a>
      </div>
    </div>
  );
}

export default function LiveMap(props: LiveMapProps) {
  // MapLibre reads its gesture translations when it creates the canvas.
  return <MapContents key={props.lang} {...props} />;
}
