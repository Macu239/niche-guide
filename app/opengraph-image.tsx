import { ImageResponse } from "next/og";
import { cacheLife } from "next/cache";
import { topoMap, MAP, type Prim, type Look, type Tone } from "@/lib/trail";
import { TIER_INFO } from "@/lib/tiers";
import { SITE_URL, TAGLINE } from "@/lib/site";

export const alt = `小眾生存指南：${TAGLINE}`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// Same values as the tokens in app/globals.css: the image is drawn without the stylesheet
const C = { paper: "#ffffff", ink: "#141414", ink2: "#5c5c5c", ahead: "#8a8a86" };
const TONE: Record<Tone, string> = {
  ink: "#141414",
  muted: "#5c5c5c",
  faint: "#cfcfca",
  line: "#e2e2df",
  contour: "#d0d0cb",
  "contour-faint": "#ececea",
};
const LOOK: Record<Look, { width: number; dash?: string }> = {
  road: { width: 1.4 },
  trail: { width: 1.6, dash: "6 4" },
  forest: { width: 1.4 },
  mountain: { width: 1.3 },
  ring: { width: 1 },
  contour: { width: 0.8 },
};

const TITLE = "小眾生存指南";
const HOST = SITE_URL.replace("https://", "");
const LABELS = TIER_INFO.map((t) => `${t.env} ${t.name}`);

/**
 * Downloads only the glyphs a text needs from Google Fonts, as a TrueType font ImageResponse can read.
 * The full Noto Sans TC is several MB; a subset keeps the image under the 500 KB bundle limit.
 * @param text - Every character the font must cover.
 * @param weight - 400 or 700.
 * @returns The font file.
 */
async function loadFont(text: string, weight: 400 | 700): Promise<ArrayBuffer> {
  "use cache"; // with cacheComponents an uncached fetch never resolves during the build
  cacheLife("max");
  const css = await fetch(
    `https://fonts.googleapis.com/css2?family=Noto+Sans+TC:wght@${weight}&text=${encodeURIComponent(text)}`,
  ).then((r) => r.text());
  const url = css.match(/src: url\((.+?)\) format\('(opentype|truetype)'\)/)?.[1];
  if (!url) throw new Error(`Noto Sans TC ${weight}: no TrueType source in the Google Fonts CSS`);
  return fetch(url).then((r) => r.arrayBuffer());
}

/**
 * Draws one primitive from lib/trail with inline colours, since ImageResponse has no stylesheet.
 * Mirrors components/trail/Shape.tsx and the .sig-, .line-, .dot- and .band- rules.
 * @param p - A path, dot or band.
 */
function OgShape({ p }: { p: Prim }) {
  if (p.kind === "dot") return <circle cx={p.cx} cy={p.cy} r={p.r} fill={TONE[p.tone]} />;
  if (p.kind === "band") return null; // a blank map has no band reached yet
  const look = LOOK[p.look];
  return (
    <path
      d={p.d}
      fill="none"
      stroke={TONE[p.tone]}
      strokeWidth={look.width}
      strokeDasharray={look.dash}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  );
}

/**
 * The share image (1200x630): title and tagline on the left, the home page's blank contour map on
 * the right. Band labels are HTML on top of the SVG so they use the same subset font as the title.
 */
export default async function Image() {
  // fetched here, not at module scope: every page imports this file for its og:image tags
  const [bold, regular] = await Promise.all([
    loadFont(TITLE + LABELS.map((l) => l.split(" ")[0]).join(""), 700),
    loadFont(TAGLINE + HOST + LABELS.map((l) => l.split(" ")[1]).join("") + "起點", 400),
  ]);
  const g = topoMap([]);
  const h = 560;
  const s = h / MAP.H; // map units to image px
  const w = Math.round(MAP.W * s);

  return new ImageResponse(
    (
      <div style={{ display: "flex", width: "100%", height: "100%", background: C.paper, padding: "35px 80px" }}>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", flex: 1 }}>
          <div style={{ fontSize: 84, fontWeight: 700, color: C.ink, lineHeight: 1.15, whiteSpace: "nowrap" }}>{TITLE}</div>
          <div style={{ marginTop: 24, fontSize: 38, color: C.ink2 }}>{TAGLINE}</div>
          <div style={{ marginTop: 72, fontSize: 26, color: C.ink2 }}>{HOST}</div>
        </div>
        <div style={{ display: "flex", position: "relative", width: w, height: h }}>
          <svg width={w} height={h} viewBox={`0 0 ${MAP.W} ${MAP.H}`}>
            {g.prims.map((p, i) => (
              <OgShape key={i} p={p} />
            ))}
            {g.ahead && <path d={g.ahead} fill="none" stroke={C.ahead} strokeWidth={1.5} strokeDasharray="2 5" strokeLinecap="round" />}
            <rect x={g.start[0] - 6} y={g.start[1] - 6} width={12} height={12} fill={C.paper} stroke={C.ink} strokeWidth={2} />
          </svg>
          {g.labels.map((l) => {
            const [env, name] = LABELS[l.tier].split(" ");
            const lw = (env.length + name.length + 1) * 10.5 * s + 16;
            return (
              <div
                key={l.tier}
                style={{
                  position: "absolute",
                  left: l.x * s - lw / 2,
                  top: (l.y - 11) * s,
                  width: lw,
                  height: 15 * s,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  background: C.paper,
                  color: C.ink2,
                  fontSize: 11 * s,
                }}
              >
                <span style={{ fontWeight: 700 }}>{env}</span>
                <span style={{ marginLeft: 3 * s, fontSize: 10 * s }}>{name}</span>
              </div>
            );
          })}
          <div
            style={{
              position: "absolute",
              left: (g.start[0] - 12) * s - 60,
              top: (g.start[1] - 8) * s,
              width: 60,
              display: "flex",
              justifyContent: "flex-end",
              fontSize: 11 * s,
              color: C.ink,
            }}
          >
            起點
          </div>
        </div>
      </div>
    ),
    {
      ...size,
      fonts: [
        { name: "Noto Sans TC", data: bold, weight: 700, style: "normal" },
        { name: "Noto Sans TC", data: regular, weight: 400, style: "normal" },
      ],
    },
  );
}
