import type { Frame, Pixel } from "./view";

const clamp = (n: number, low: number, high: number) => Math.max(low, Math.min(n, high));

function overlaps(a: Frame, b: Frame) {
  return a.x < b.x + b.width && b.x < a.x + a.width
    && a.y < b.y + b.height && b.y < a.y + a.height;
}

function target({ x, y }: Pixel) {
  return { x: x - 22, y: y - 22, width: 44, height: 44 };
}

export function closestEdge(anchor: Pixel, box: Frame): Pixel {
  return {
    x: clamp(anchor.x, box.x, box.x + box.width),
    y: clamp(anchor.y, box.y, box.y + box.height),
  };
}

function gap(a: Pixel, b: Pixel) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** Vehicles go first. Spread stacked stops just enough to tap, keeping their
 * real coordinates as the ends of the leader lines. Don't pin offscreen items. */
export function positions(anchors: Pixel[], frame: Frame) {
  const occupied: Frame[] = [];
  return anchors.map(anchor => {
    const { x, y } = anchor;
    if (!overlaps(target(anchor), frame)) return anchor;
    const free = (p: Pixel) => !occupied.some(other => overlaps(other, target(p)));
    let point = anchor;
    if (!free(anchor)) {
      const candidates: Pixel[] = [];
      for (const other of occupied) {
        if (gap(anchor, closestEdge(anchor, other)) > 70) continue;
        for (const cx of [x, other.x - 22, other.x + 66]) {
          for (const cy of [y, other.y - 22, other.y + 66]) {
            candidates.push({
              x: clamp(cx, frame.x + 22, frame.x + frame.width - 22),
              y: clamp(cy, frame.y + 22, frame.y + frame.height - 22),
            });
          }
        }
      }
      const best = candidates.sort((a, b) => gap(a, anchor) - gap(b, anchor)).find(free);
      if (best) point = best;
    }
    occupied.push(target(point));
    return point;
  });
}

/** Place the still markers first, so one that moves gives way to them and never
 * pushes them aside. The result keeps the order given. */
export function settle(anchors: Pixel[], still: boolean[], frame: Frame) {
  const order = anchors.map((_, i) => i).sort((a, b) => Number(still[b]) - Number(still[a]));
  const placed = positions(order.map(i => anchors[i]), frame);
  const result: Pixel[] = [];
  order.forEach((i, at) => { result[i] = placed[at]; });
  return result;
}

/** Reserve marker targets before placing tags. Try both sides, then above
 * and below. If a dense overview is full the button keeps its complete name. */
export function tags(anchors: Pixel[], labelled: boolean[], frame: Frame, heights?: number[]) {
  const occupied = anchors.map(target);
  const preferred = clamp(Math.floor(frame.width * 0.46), 112, 164);
  return anchors.map(({ x, y }, i): Frame | undefined => {
    if (!labelled[i] || !overlaps(target({ x, y }), frame)) return;
    const height = heights?.[i] ?? 70;
    const inline = clamp(x - preferred / 2, frame.x + 4, frame.x + frame.width - preferred - 4);
    const block = clamp(y - height / 2, frame.y + 4, frame.y + frame.height - height - 4);
    // Put short place names directly above or below their own pin, away
    // from the middle of the route, before considering a leader line.
    if (height === 22) {
      const above = y - height - 23, below = y + 23;
      const ys = y < frame.y + frame.height / 2 ? [above, below] : [below, above];
      for (const ty of ys) {
        const box = { x: inline, y: ty, width: preferred, height };
        if (ty < frame.y || ty + height > frame.y + frame.height || occupied.some(o => overlaps(box, o))) continue;
        occupied.push(box);
        return box;
      }
    }
    // Slide the tag past a nearby vehicle or stop before giving up its space.
    let best: Frame | undefined;
    let nearest = 80;
    for (const other of occupied) {
      if (gap(anchors[i], closestEdge(anchors[i], other)) > nearest) continue;
      for (const start of [other.x + other.width + 4, other.x - preferred - 4, inline]) {
        const tx = Math.max(frame.x + 4, start);
        const width = Math.min(start + preferred, frame.x + frame.width - 4) - tx;
        if (width < 92) continue;
        for (const ty of [block, y - height - 26, y + 26, other.y - height - 4, other.y + other.height + 4]) {
          if (ty < frame.y + 4 || ty + height > frame.y + frame.height - 4) continue;
          const box = { x: tx, y: ty, width, height };
          const distance = gap(anchors[i], closestEdge(anchors[i], box)) + (preferred - width) / 4;
          if (distance >= nearest || occupied.some(item => overlaps(box, item))) continue;
          nearest = distance;
          best = box;
        }
      }
    }
    if (best) occupied.push(best);
    return best;
  });
}
