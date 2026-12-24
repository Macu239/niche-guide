import { Suspense } from "react";
import { connection } from "next/server";
import { todayTaipei } from "@/lib/date";
import Header from "@/components/Header";
import { readPlayerId } from "@/lib/player";
import { qkeys, SLOTS } from "@/lib/keys";
import { redis } from "@/lib/redis";
import { getPlayed } from "@/lib/played";

/**
 * Reads what the homepage needs for today, then hands it to the client view.
 * Never pass question texts from here: the homepage HTML must not reveal them before the timer starts.
 */
async function TodayHome() {
  await connection(); // runs per request, so new Date() is the real today
  const date = todayTaipei();

  const pid = await readPlayerId();
  const keys = Array.from({ length: SLOTS }, (_, i) => qkeys(date, i + 1).text);
  const [played, texts] = await Promise.all([
    pid ? getPlayed(date, pid) : {},
    redis.mget<(string | null)[]>(...keys),
  ]);

  const slots = texts
    .map((text, i) => (text === null ? null : i + 1))
    .filter((s) => s !== null);
  // step 4: render <HomeClient date={date} slots={slots} played={played} /> instead
  return (
    <main className="page">
      <Header date={date} />
    </main>
  );
}

/** The homepage. The loading line keeps the layout steady while Redis answers. */
export default function Home() {
  return (
    <Suspense
      fallback={
        <p role="status" className="loading">
          載入中…
        </p>
      }
    >
      <TodayHome />
    </Suspense>
  );
}
