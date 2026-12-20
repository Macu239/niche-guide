import type { Prim } from "@/lib/trail";

/**
 * Draws one primitive from lib/trail as SVG. Only geometry is set here; the look
 * (stroke width, dashes) and the tone (colour) come from classes in app/globals.css.
 * @param p - A path, dot or band.
 */
export default function Shape({ p }: { p: Prim }) {
  if (p.kind === "dot") return <circle cx={p.cx} cy={p.cy} r={p.r} className={`dot-${p.tone}`} />;
  if (p.kind === "band") return <path d={p.d} className={`band band-${p.tier}`} />;
  return <path d={p.d} className={`sig-${p.look} line-${p.tone}`} />;
}
