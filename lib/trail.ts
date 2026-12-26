/**
 * Geometry for the exploration map and the trail strip. Pure functions, no DOM:
 * components turn the returned primitives into SVG.
 * No colours or line widths here: each primitive names its look and tone,
 * and app/globals.css turns those into styles (.sig-trail, .line-ink, .band-2, ...).
 *
 * Tiers are indexes 0..4 (大眾 .. 超小眾); -1 means time ran out on that question.
 */

export type Pt = [number, number];

/** Which colour a piece takes: ink (walked), muted, faint (ahead), line, contour, contour-faint. */
export type Tone = "ink" | "muted" | "faint" | "line" | "contour" | "contour-faint";

/** Which line style a path has: one per environment, plus the plain rings and contours. */
export type Look = "road" | "trail" | "forest" | "mountain" | "ring" | "contour";

export type Prim =
  | { kind: "path"; d: string; look: Look; tone: Tone }
  | { kind: "dot"; cx: number; cy: number; r: number; tone: Tone }
  | { kind: "band"; d: string; tier: number }; // the green wash of one band reached today

const r1 = (n: number) => Math.round(n * 10) / 10;
const poly = (pts: Pt[]) => pts.map((p) => `${r1(p[0])} ${r1(p[1])}`).join(" L");

/**
 * Calls fn at a fixed spacing along a polyline, with the unit normal at that point.
 * @param pts - The polyline.
 * @param closed - True to also walk the segment from the last point back to the first.
 * @param step - Distance between calls, in px.
 * @param fn - Receives x, y and the normal (nx, ny).
 */
function walk(pts: Pt[], closed: boolean, step: number, fn: (x: number, y: number, nx: number, ny: number) => void) {
  const seq = closed ? [...pts, pts[0]] : pts;
  let carry = 0;
  for (let i = 0; i < seq.length - 1; i++) {
    const [ax, ay] = seq[i];
    const [bx, by] = seq[i + 1];
    const dx = bx - ax;
    const dy = by - ay;
    const len = Math.hypot(dx, dy);
    if (len === 0) continue;
    const ux = dx / len;
    const uy = dy / len;
    let s = carry;
    while (s <= len) {
      fn(ax + ux * s, ay + uy * s, -uy, ux);
      s += step;
    }
    carry = s - len;
  }
}

/**
 * A polyline shifted sideways by `off` px, as a path string.
 * @param pts - The polyline.
 * @param off - Offset in px; positive is to the left of the direction of travel.
 * @param closed - True for a ring.
 */
function offsetPath(pts: Pt[], off: number, closed: boolean): string {
  const n = pts.length;
  const out = pts.map((pt, i) => {
    const p = closed ? pts[(i - 1 + n) % n] : pts[Math.max(0, i - 1)];
    const q = closed ? pts[(i + 1) % n] : pts[Math.min(n - 1, i + 1)];
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    return [pt[0] - ((q[1] - p[1]) / len) * off, pt[1] + ((q[0] - p[0]) / len) * off] as Pt;
  });
  return `M${poly(out)}${closed ? " Z" : ""}`;
}

/**
 * One environment's line signature along a polyline:
 * 柏油路 double line, 步道 dashes, 森林 ticks, 山區 zigzag, 未開發 dots.
 * @param pts - The polyline to follow.
 * @param tier - 0..4.
 * @param tone - Its colour, as a tone name.
 * @param closed - True for a ring.
 * @returns SVG primitives.
 */
export function signature(pts: Pt[], tier: number, tone: Tone, closed: boolean): Prim[] {
  const out: Prim[] = [];
  if (tier === 0) {
    out.push({ kind: "path", d: offsetPath(pts, 2.2, closed), look: "road", tone });
    out.push({ kind: "path", d: offsetPath(pts, -2.2, closed), look: "road", tone });
  } else if (tier === 1) {
    out.push({ kind: "path", d: `M${poly(pts)}${closed ? " Z" : ""}`, look: "trail", tone });
  } else if (tier === 2) {
    // all the ticks as one path: one SVG element instead of dozens
    const ticks: string[] = [];
    walk(pts, closed, 7, (x, y, nx, ny) => {
      ticks.push(`M${r1(x - nx * 3)} ${r1(y - ny * 3)} L${r1(x + nx * 3)} ${r1(y + ny * 3)}`);
    });
    out.push({ kind: "path", d: ticks.join(" "), look: "forest", tone });
  } else if (tier === 3) {
    const zz: Pt[] = [];
    let i = 0;
    walk(pts, closed, 4.5, (x, y, nx, ny) => {
      const s = i++ % 2 === 0 ? 2.8 : -2.8;
      zz.push([x + nx * s, y + ny * s]);
    });
    if (closed && zz.length) zz.push(zz[0]);
    out.push({ kind: "path", d: `M${poly(zz)}`, look: "mountain", tone });
  } else {
    walk(pts, closed, 7, (x, y) => out.push({ kind: "dot", cx: r1(x), cy: r1(y), r: 1.4, tone }));
  }
  return out;
}

/* ---------------- The map, seen from above ---------------- */

export const MAP = { W: 312, H: 336, cx: 156, cy: 166, R: 148, bands: [1.0, 0.82, 0.66, 0.51, 0.36, 0] } as const;

/** A slight wobble so the rings look surveyed, not drawn with a compass. */
const wobble = (th: number) => 1 + 0.055 * Math.sin(2 * th + 0.7) + 0.035 * Math.sin(3 * th + 2.1) + 0.02 * Math.sin(5 * th + 0.4);

/**
 * A point on the map.
 * @param frac - Distance from the centre as a fraction of MAP.R (1 = outer edge).
 * @param deg - Angle in degrees, SVG convention (0 = right, 90 = down).
 */
function mapPt(frac: number, deg: number): Pt {
  const th = (deg * Math.PI) / 180;
  const r = MAP.R * frac * wobble(th);
  return [MAP.cx + r * Math.cos(th), MAP.cy + r * Math.sin(th)];
}
const ring = (frac: number, steps: number): Pt[] => Array.from({ length: steps }, (_, i) => mapPt(frac, (i * 360) / steps));
const ringD = (frac: number) => `M${poly(ring(frac, 120))} Z`;
const bandMid = (t: number) => (MAP.bands[t] + MAP.bands[t + 1]) / 2;

/**
 * Where the i-th of n stops sits. Up to 4 stops climb the left flank as one walk;
 * longer days use both flanks and skip the label column at the top.
 * @returns Degrees, SVG convention.
 */
function stopAngle(i: number, n: number): number {
  if (n <= 4) return n === 1 ? 140 : 112 + (i * 118) / (n - 1);
  const span = 180;
  const a = (i / (n - 1)) * span;
  return a < span / 2 ? 135 + a : 315 + (a - span / 2);
}

export type MapStop = {
  index: number;
  x: number;
  y: number;
  tier: number;
  timedOut: boolean;
  furthest: boolean;
  tagX: number;
  tagY: number;
};

export type MapLabel = { x: number; y: number; tier: number; reached: boolean };

export type TopoMap = {
  prims: Prim[];
  labels: MapLabel[];
  stops: MapStop[];
  route: string;
  arrows: string[];
  ahead: string | null;
  start: Pt;
  furthest: number;
};

/**
 * Everything needed to draw one day on the map.
 * @example topoMap([3, 0, 4]) // 小眾, 大眾, 超小眾
 * @param tiers - One tier per question in answer order; -1 where time ran out.
 * @returns Terrain primitives, band labels, stops, the route and its arrows.
 */
export function topoMap(tiers: number[]): TopoMap {
  const f = Math.max(-1, ...tiers);
  const prims: Prim[] = [];

  // explored ground: a slightly deeper wash for every band reached
  for (let t = 0; t <= Math.min(f, 4); t++) {
    let d = ringD(MAP.bands[t]);
    if (t < 4) d += ` ${ringD(MAP.bands[t + 1])}`;
    prims.push({ kind: "band", d, tier: t });
  }
  for (let b = 1; b < 5; b++) prims.push({ kind: "path", d: ringD(MAP.bands[b]), look: "ring", tone: "line" });
  // extra contours get denser as the ground gets rarer (steeper)
  const extra = [[], [], [0.5], [0.33, 0.66]];
  extra.forEach((us, t) =>
    us.forEach((u) => {
      const fr = MAP.bands[t + 1] + (MAP.bands[t] - MAP.bands[t + 1]) * u;
      prims.push({ kind: "path", d: ringD(fr), look: "contour", tone: t <= f ? "contour" : "contour-faint" });
    }),
  );
  for (let t = 0; t < 4; t++) prims.push(...signature(ring(bandMid(t), 160), t, t <= f ? "muted" : "faint", true));
  // the uncharted core: a field of dots
  const coreTone: Tone = f >= 4 ? "ink" : "faint";
  for (let gx = -56; gx <= 56; gx += 8) {
    for (let gy = -56; gy <= 56; gy += 8) {
      const th = Math.atan2(gy, gx);
      if (Math.hypot(gx, gy) < MAP.R * MAP.bands[4] * wobble(th) - 5) {
        prims.push({ kind: "dot", cx: MAP.cx + gx + ((gy / 8) % 2 ? 4 : 0), cy: MAP.cy + gy, r: 1.2, tone: coreTone });
      }
    }
  }

  const labels: MapLabel[] = [0, 1, 2, 3, 4].map((t) => {
    const [x, y] = mapPt(t === 4 ? 0.27 : bandMid(t), 270);
    return { x: r1(x), y: r1(y + 4), tier: t, reached: t <= f };
  });

  const start: Pt = [MAP.cx, MAP.cy + MAP.R * wobble(Math.PI / 2) + 12];
  const pts: Pt[] = [start];
  let waiting = 0;
  const firstFurthest = tiers.indexOf(f);
  const stops: MapStop[] = tiers.map((t, i) => {
    let p: Pt;
    if (t < 0) {
      waiting += 1;
      p = [start[0] + 26 * waiting, start[1]];
    } else {
      p = mapPt(t === 4 ? 0.13 : bandMid(t), stopAngle(i, tiers.length));
      pts.push(p);
    }
    const ang = Math.atan2(p[1] - MAP.cy, p[0] - MAP.cx);
    return {
      index: i,
      x: r1(p[0]),
      y: r1(p[1]),
      tier: t,
      timedOut: t < 0,
      furthest: t >= 0 && i === firstFurthest,
      tagX: r1(t === 4 ? p[0] + 32 : p[0] + Math.cos(ang) * 26),
      tagY: r1(t === 4 ? p[1] + 4 : p[1] + Math.sin(ang) * 26 + 4),
    };
  });

  let route = `M${r1(start[0])} ${r1(start[1])}`;
  const arrows: string[] = [];
  for (let j = 1; j < pts.length; j++) {
    const [ax, ay] = pts[j - 1];
    const [cx, cy] = pts[j];
    const dx = cx - ax;
    const dy = cy - ay;
    const len = Math.hypot(dx, dy) || 1;
    const bend = (j % 2 ? 1 : -1) * Math.min(8, len * 0.08);
    const qx = (ax + cx) / 2 - (dy / len) * bend;
    const qy = (ay + cy) / 2 + (dx / len) * bend;
    route += ` Q${r1(qx)} ${r1(qy)} ${r1(cx)} ${r1(cy)}`;
    if (len > 40) {
      // a chevron at the middle of the leg, pointing the way walked
      const ux = dx / len;
      const uy = dy / len;
      const mx = (ax + 2 * qx + cx) / 4;
      const my = (ay + 2 * qy + cy) / 4;
      arrows.push(
        `M${r1(mx - ux * 5 - uy * 4)} ${r1(my - uy * 5 + ux * 4)} L${r1(mx + ux * 2)} ${r1(my + uy * 2)} L${r1(mx - ux * 5 + uy * 4)} ${r1(my - uy * 5 - ux * 4)}`,
      );
    }
  }
  const last = pts[pts.length - 1];
  // the dotted way on toward the core; on a blank map it runs straight in from the trailhead
  const ahead = f < 4 ? `M${r1(last[0])} ${r1(last[1])} L${MAP.cx} ${MAP.cy}` : null;

  return { prims, labels, stops, route, arrows, ahead, start, furthest: f };
}

/* ---------------- The strip: the map from trailhead to core, laid flat ---------------- */

export const STRIP = { W: 312, y: 12 } as const;

/**
 * The five stretches of the strip, each in its own signature.
 * @param reached - Highest tier walked so far; stretches up to it are ink, the rest faint.
 * @returns One list of primitives per stretch, so each can animate on its own.
 */
export function stripStretches(reached: number): Prim[][] {
  const seg = STRIP.W / 5;
  return [0, 1, 2, 3, 4].map((t) =>
    signature([[t * seg + 3, STRIP.y], [(t + 1) * seg - 3, STRIP.y]], t, t <= reached ? "ink" : "faint", false),
  );
}

/**
 * Where a marker for a tier sits on the strip.
 * @param tier - 0..4.
 * @param nth - How many earlier markers already sit on this stretch (they are spread 16px apart).
 * @returns The x coordinate in strip units (0..STRIP.W).
 */
export function stripX(tier: number, nth = 0): number {
  return (tier + 0.5) * (STRIP.W / 5) + nth * 16;
}
