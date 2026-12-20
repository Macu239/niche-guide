"use client";
import { useMemo } from "react";
import { topoMap, MAP } from "@/lib/trail";
import { TIER_INFO } from "@/lib/tiers";
import Shape from "./Shape";

/**
 * The exploration map: five environments as contour rings, the day's route from the trailhead,
 * one numbered stop per answer. Scales to its container's width. Styles are in app/globals.css (.map*).
 * @param tiers - One tier per question (0..4, -1 = time ran out).
 * @param selected - The selected question index, or -1.
 * @param onSelect - Called with a question index when its stop is pressed. Omit for a static map.
 * @param stopLabels - A full sentence per stop for screen readers.
 */
export default function TrailMap({
  tiers,
  selected = -1,
  onSelect,
  stopLabels = [],
}: {
  tiers: number[];
  selected?: number;
  onSelect?: (i: number) => void;
  stopLabels?: string[];
}) {
  const g = useMemo(() => topoMap(tiers), [tiers]);
  const furthest = g.stops.find((s) => s.furthest);
  const pct = (v: number, of: number) => `${(v / of) * 100}%`;

  return (
    <div className="map">
      <svg aria-hidden viewBox={`0 0 ${MAP.W} ${MAP.H}`} className="map__svg">
        {g.prims.map((p, i) => (
          <Shape key={i} p={p} />
        ))}
        {g.ahead && <path d={g.ahead} className="map__ahead" />}
        <path d={g.route} className="map__route" />
        {g.arrows.map((d, i) => (
          <path key={i} d={d} className="map__arrow" />
        ))}
        {g.labels.map((l) => {
          // a paper (or band-coloured) box behind the label, so the lines don't run through the text
          const w = `${TIER_INFO[l.tier].env} ${TIER_INFO[l.tier].name}`.length * 10.5 + 8;
          return (
            <g key={l.tier}>
              <rect x={l.x - w / 2} y={l.y - 11} width={w} height={15} className={l.reached ? `band-${l.tier}` : "map__label-bg"} />
              <text x={l.x} y={l.y} className={l.reached ? "map__label is-reached" : "map__label"}>
                {TIER_INFO[l.tier].env}
                <tspan dx={3} className="map__label-tier">
                  {TIER_INFO[l.tier].name}
                </tspan>
              </text>
            </g>
          );
        })}
        <rect x={g.start[0] - 6} y={g.start[1] - 6} width={12} height={12} className="map__start" />
        <text x={g.start[0] - 12} y={g.start[1] + 4} className="map__start-label">
          起點
        </text>
        {furthest && (
          <text x={furthest.tagX} y={furthest.tagY} className="map__furthest">
            最遠
          </text>
        )}
      </svg>
      {g.stops.map((s) => (
        <button
          key={s.index}
          type="button"
          disabled={!onSelect}
          aria-pressed={onSelect ? s.index === selected : undefined}
          aria-label={stopLabels[s.index] ?? `第 ${s.index + 1} 站`}
          onClick={() => onSelect?.(s.index)}
          className={s.timedOut ? "map__stop is-timeout" : "map__stop"}
          style={{ left: pct(s.x, MAP.W), top: pct(s.y, MAP.H) }}
        >
          <span className="map__stop-mark">{s.index + 1}</span>
        </button>
      ))}
    </div>
  );
}
