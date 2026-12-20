"use client";
import { useEffect, useState } from "react";
import TrailMap from "./trail/TrailMap";
import { summarize, type DayQuestion, type Outcome } from "@/lib/progress";
import { TIER_INFO } from "@/lib/tiers";

type Rank = { total: number; beat: number; withBots: boolean };

/**
 * The share text: no answers, so nothing is spoiled.
 * @example
 * // 小眾生存指南 12/20  18/30
 * // 1 山區 ■■■■□
 * @param date - The Taipei date.
 * @param tiers - One tier per question (-1 = time ran out).
 * @param total - The day's total.
 * @param max - The highest possible total.
 */
export function shareText(date: string, tiers: number[], total: number, max: number): string {
  const [, m, d] = date.split("-").map(Number);
  const rows = tiers.map((t, i) => {
    const name = t < 0 ? "時間到" : TIER_INFO[t].env;
    const cells = [0, 1, 2, 3, 4].map((k) => (t >= 0 && k <= t ? "■" : "□")).join("");
    return `${i + 1} ${name.padEnd(3, "　")} ${cells}`;
  });
  return [`小眾生存指南 ${m}/${d}  ${total}/${max}`, ...rows, "niche-guide.vercel.app"].join("\n");
}

/**
 * Today's results. The map comes first and is the largest thing on the page; the furthest stop is
 * selected by default. Then 今日發現, the list of today's accepted answers, and the share link.
 * Score, 最遠, map shading, stops and rows all derive from `summarize(results)`.
 * @param date - The Taipei date.
 * @param questions - Today's questions.
 * @param results - Today's outcomes, one per question.
 */
export default function Results({ date, questions, results }: { date: string; questions: DayQuestion[]; results: Outcome[] }) {
  const { tiers, total, furthest, found } = summarize(results);
  const [sel, setSel] = useState(() => Math.max(0, tiers.indexOf(furthest)));
  const [rank, setRank] = useState<Rank | null>(null);
  const [copied, setCopied] = useState(false);
  const max = 10 * questions.length;

  useEffect(() => {
    fetch("/api/finish", { method: "POST" })
      .then((r) => (r.ok ? (r.json() as Promise<Rank>) : null))
      .then((d) => d && setRank(d))
      .catch(() => {}); // the ranking is optional: without it, the line is simply not shown
  }, []);

  const stopLabels = tiers.map((t, i) => {
    const o = results[i];
    return t < 0 || !o || o.status !== "accepted"
      ? `第 ${i + 1} 站：時間到，留在起點`
      : `第 ${i + 1} 站：${o.canonical}，${TIER_INFO[t].env}，${TIER_INFO[t].name}，${o.points} 分`;
  });
  const sq = results[sel];
  const st = tiers[sel];

  /** Copies (or shares, where the phone offers it) the spoiler-free route text. */
  async function share() {
    const text = shareText(date, tiers, total, max);
    try {
      if (navigator.share) await navigator.share({ text });
      else await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      /* the player closed the share sheet */
    }
  }

  return (
    <div className="results">
      <h1 className="visually-hidden">今日探索</h1>
      <div className="results__grid">
        <section aria-labelledby="map-title" className="results__map">
          <div className="score">
            <span className="score__total">
              <span className="score__number">{total}</span>
              <span className="muted"> / {max} 分</span>
            </span>
            <span className="score__far">
              最遠到了<strong className="accent">{furthest < 0 ? "起點" : TIER_INFO[furthest].env}</strong>
              <span className="muted"> · {found} 個發現</span>
            </span>
          </div>
          {rank && (
            <p className="rank">
              贏過 <strong>{Math.round(rank.beat * 100)}%</strong> 的玩家
              {rank.withBots && "（含模擬基準：今天真人玩家還不到 50 位）"}
            </p>
          )}
          <h2 id="map-title" className="visually-hidden">
            今日探索地圖
          </h2>
          <TrailMap tiers={tiers} selected={sel} onSelect={setSel} stopLabels={stopLabels} />
        </section>

        <div className="results__side">
          <div aria-live="polite" className="stop">
            <div className="stop__head">
              <span className="muted">第 {sel + 1} 站</span>
              <span>
                <button type="button" aria-label="上一站" onClick={() => setSel((sel + tiers.length - 1) % tiers.length)} className="icon-btn">
                  ←
                </button>
                <button type="button" aria-label="下一站" onClick={() => setSel((sel + 1) % tiers.length)} className="icon-btn">
                  →
                </button>
              </span>
            </div>
            <p className="stop__question">{questions[sel].text}</p>
            <div className="stop__row">
              <span className="stop__answer">{sq && sq.status === "accepted" ? sq.canonical : "時間到"}</span>
              <span className={st >= 0 ? "stop__points accent" : "stop__points"}>{sq && sq.status === "accepted" ? `+${sq.points}` : "0"}</span>
            </div>
            <p className="stop__tier">
              {st >= 0 ? (
                <>
                  <strong className="accent">{TIER_INFO[st].name}</strong> · {TIER_INFO[st].env}
                </>
              ) : (
                "沒有前進 · 留在起點"
              )}
            </p>
          </div>

          <section aria-labelledby="found-title" className="found">
            <h2 id="found-title" className="found__title">
              今日發現
            </h2>
            {results.map((o, i) =>
              !o || o.status !== "accepted" ? null : (
                <div key={i} className="found__item">
                  <span className="found__answer">{o.canonical}</span>
                  <span className="found__meta">
                    {TIER_INFO[tiers[i]].env} · {TIER_INFO[tiers[i]].name} · +{o.points}
                  </span>
                  <span className="found__question">{questions[i].text}</span>
                </div>
              ),
            )}
            <div className="found__actions">
              <button type="button" onClick={share} className="link-btn">
                複製路線
              </button>
              <span role="status" className="copied">
                {copied ? "已複製" : ""}
              </span>
            </div>
          </section>
        </div>
      </div>
      <div className="spacer" />
      <p className="results__next">新題目在台灣時間午夜 12 點上架</p>
      <p className="credit">Inspired by Krillion · 非商業學習專案</p>
    </div>
  );
}
