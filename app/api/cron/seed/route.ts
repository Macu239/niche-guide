import { tomorrowTaipei, yesterdayTaipei } from "@/lib/date";
import { fillEmptySlots, releaseOld } from "@/lib/schedule";
import { seedDay } from "@/lib/seed";
import { flushMisses } from "@/lib/misses";
import { flushCounts } from "@/lib/counts";
import { saveDailyStats } from "@/lib/stats";

/**
 * Nightly job, called by Vercel Cron with "Authorization: Bearer <CRON_SECRET>".
 * Schedules and seeds tomorrow first, then saves yesterday's misses, answer counts and player stats;
 * a failed flush is reported in the response and never blocks tomorrow's questions.
 * @param request - The incoming GET request.
 * @returns 200 with each job's report lines, 401 without the right secret, 500 if CRON_SECRET is unset.
 */
export async function GET(request: Request) {
  const auth = request.headers.get("authorization");

  if (!process.env.CRON_SECRET) {
    return Response.json({ error: "cron secret not set" }, { status: 500 });
  }
  if (auth !== `Bearer ${process.env.CRON_SECRET}`) {
    return Response.json({ error: "No Access" }, { status: 401 });
  }

  const tmr = tomorrowTaipei();

  //reusing the questions
  const released = await releaseOld(tmr);
  const schedule = await fillEmptySlots(tmr);

  const seed = await seedDay(tmr);

  const yesterday = yesterdayTaipei();
  let misses: string[];
  try {
    misses = await flushMisses(yesterday);
  } catch (err) {
    console.error(err);
    misses = [`failed: ${err instanceof Error ? err.message : String(err)}`];
  }

  let counts: string[] = [];
  try {
    counts = await flushCounts(yesterday);
  } catch (err) {
    console.error(err);
    counts = [`failed: ${err instanceof Error ? err.message : String(err)}`];
  }

  let stats: string;
  try {
    stats = await saveDailyStats(yesterday);
  } catch (err) {
    console.error(err);
    stats = `failed: ${err instanceof Error ? err.message : String(err)}`;
  }

  return Response.json({ date: tmr, released, schedule, seed, misses, counts, stats });
}
