import type { CSSProperties } from "react";
import { stripStretches, stripX, STRIP } from "@/lib/trail";
import { TIER_INFO } from "@/lib/tiers";
import Shape from "./Shape";

/**
 * The strip: the map from trailhead to core laid flat, five stretches in their own line styles.
 * Earlier answers are numbered black squares; the current one is the green walker.
 * The walk is CSS only (app/globals.css, .strip*): stretches this answer reaches for the first time
 * turn to ink one after another while the walker moves from the trailhead. The timing comes from
 * the --t-* variables, which are 0 under reduced motion, so the end state shows at once.
 * @param earlier - Tiers of the questions already answered today, in order (-1 = time ran out, not drawn).
 * @param current - The tier this answer reached, or null (or -1) when there is no walker.
 * @param walk - Animate the walk (points screen).
 * @param showNames - Show the environment names under the strip.
 * @param label - The sentence screen readers hear for the whole strip.
 */
export default function TrailStrip({
  earlier,
  current = null,
  walk = false,
  showNames = true,
  label,
}: {
  earlier: number[];
  current?: number | null;
  walk?: boolean;
  showNames?: boolean;
  label: string;
}) {
  const here = current !== null && current >= 0 ? current : null;
  const before = Math.max(-1, ...earlier);
  const reached = here === null ? before : Math.max(before, here);
  const stretches = stripStretches(reached);
  const used = [0, 0, 0, 0, 0]; // markers already placed on each stretch, so they sit side by side
  const pct = (x: number) => `${(x / STRIP.W) * 100}%`;

  return (
    <div role="img" aria-label={label}>
      <div className="strip">
        <svg aria-hidden viewBox={`0 -2 ${STRIP.W} 28`} className="strip__svg">
          {stretches.map((prims, t) => {
            const isNew = walk && t > before && t <= reached; // walked for the first time by this answer
            return (
              <g key={t} className={isNew ? "strip__stretch is-new" : "strip__stretch"} style={isNew ? ({ "--i": t } as CSSProperties) : undefined}>
                {prims.map((p, i) => (
                  <Shape key={i} p={p} />
                ))}
              </g>
            );
          })}
        </svg>
        {earlier.map((t, i) =>
          t < 0 ? null : (
            <span key={i} aria-hidden className="strip__mark" style={{ left: pct(stripX(t, used[t]++)) }}>
              {i + 1}
            </span>
          ),
        )}
        {here !== null && (
          <span
            aria-hidden
            className={walk ? "strip__mark strip__mark--walker is-walking" : "strip__mark strip__mark--walker"}
            style={{ left: pct(stripX(here, used[here])), "--stretches": here + 0.5 } as CSSProperties}
          >
            {earlier.length + 1}
          </span>
        )}
      </div>
      {showNames && (
        <div aria-hidden className="strip__names">
          {TIER_INFO.map((t, i) => (
            <span key={t.env} className={`strip__name${i <= reached ? " is-reached" : ""}${i === here ? " is-here" : ""}`}>
              {t.env}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
