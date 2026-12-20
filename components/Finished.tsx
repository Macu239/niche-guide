"use client";
import { useEffect, useState } from "react";

type Rank = { total: number; beat: number; withBots: boolean };

/**
 * The finished screen: today's total, plus how many players it beat.
 * Asks /api/finish once when it appears; the server saves the total and returns the percentile.
 * The percentile is optional: if the request fails, only the total is shown.
 * @param total - The day's total as the player saw it (summed from localStorage results).
 */
export default function Finished({ total }: { total: number }) {
  const [rank, setRank] = useState<Rank | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    fetch("/api/finish", { method: "POST" })
      .then((r) => (r.ok ? (r.json() as Promise<Rank>) : null))
      .then((d) => {
        if (d) setRank(d);
        else setFailed(true);
      })
      .catch(() => setFailed(true));
  }, []);

  return (
    <div>
      <h3>今日總分：{total} 分</h3>
      {rank ? (
        <p>
          贏過 {Math.round(rank.beat * 100)}% 的玩家
          {rank.withBots && "（含模擬基準）"}
        </p>
      ) : (
        !failed && <p aria-live="polite">計算排名中...</p>
      )}
    </div>
  );
}
