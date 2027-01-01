import { dkeys } from "./keys";
import { redis } from "./redis";
import { db } from "./db";
import { dailyStats } from "./schema";
import { addDays } from "./date";

/**
 * Saves one finished day's player counts to daily_stats, for the /admin retention table.
 * Finishers come from the day's real scores set (pid -> total, written by /api/finish);
 * "returned" is how many of them are also in the day before's set.
 * Only the two counts are stored, never the pids, and the Redis sets are left to expire on their own.
 * Run it for yesterday: both sets still exist then (their TTL is 3 days, refreshed on every finish).
 * If the day before's set has already expired, returned comes out as 0.
 * Safe to run twice for the same day: the row is overwritten, not added to.
 * @param date - The Taipei date (YYYY-MM-DD) to save.
 * @returns One report line.
 */
async function saveDailyStats(date: string): Promise<string> {
  const [today, before] = await Promise.all([
    redis.zrange<string[]>(dkeys(date).real, 0, -1),
    redis.zrange<string[]>(dkeys(addDays(date, -1)).real, 0, -1),
  ]);

  const seen = new Set(before);
  const finishers = today.length;
  const returned = today.filter((pid) => seen.has(pid)).length;

  await db
    .insert(dailyStats)
    .values({ date, finishers, returned })
    .onConflictDoUpdate({ target: dailyStats.date, set: { finishers, returned } });

  return `${date}: ${finishers} finishers, ${returned} returned`;
}

export { saveDailyStats };
