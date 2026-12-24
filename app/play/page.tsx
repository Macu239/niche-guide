import { Suspense } from "react";
import { connection } from "next/server";
import { GameClient } from "@/components";
import { redis } from "@/lib/redis";
import { qkeys, SLOTS } from "@/lib/keys";
import { todayTaipei } from "@/lib/date";
import type { DayQuestion } from "@/lib/progress";
import Header from "@/components/Header";
import { readPlayerId } from "@/lib/player";
import { getPlayed } from "@/lib/played";

/** Reads today's question texts from Redis and starts the game, or says there are none. */
async function TodayGame() {
  await connection(); // "this part runs per request", so new Date() is the real today
  const date = todayTaipei();
  const keys = Array.from({ length: SLOTS }, (_, i) => qkeys(date, i + 1).text);

  //re-play validation
  const pid = await readPlayerId();
  const [played, texts] = await Promise.all([
    pid ? getPlayed(date, pid) : {},
    redis.mget<(string | null)[]>(...keys),
  ]);

  const qs = texts
    .map((text, i) => ({ slot: i + 1, text }))
    .filter((q): q is DayQuestion => q.text !== null);
  if (qs.length === 0) return <NoQuestions date={date} />;
  return <GameClient questions={qs} date={date} played={played} />;
}

/**
 * Shown when no question was seeded for today.
 * @param date - The Taipei date.
 */
function NoQuestions({ date }: { date: string }) {
  return (
    <main className="page">
      <Header date={date} />
      <h1 className="empty__title">今天沒有題目</h1>
      <p className="empty__text">新題目在台灣時間午夜 12 點上架。</p>
    </main>
  );
}

/** The day's game. The loading line keeps the layout steady while Redis answers. */
export default function Play() {
  return (
    <Suspense
      fallback={
        <p role="status" className="loading">
          載入中…
        </p>
      }
    >
      <TodayGame />
    </Suspense>
  );
}
