import { qkeys, SLOTS } from "./keys";
import { db } from "./db";
import { misses, questions } from "./schema";
import { and, eq, sql } from "drizzle-orm";
import { redis } from "./redis";

/**
 * Moves one day's wrong guesses from Redis into the Postgres misses table.
 * Counts are added to existing rows (upsert); each Redis hash is deleted only after it is saved.
 * Call it for a finished day (yesterday), so no guesses arrive after the flush.
 * @param date - The Taipei date (YYYY-MM-DD) whose misses to save.
 * @returns One report line per slot.
 */
async function flushMisses(date: string): Promise<string[]> {
  const out: string[] = [];
  for (let slot = 1; slot <= SLOTS; slot++) {
    const k = qkeys(date, slot);
    const h = await redis.hgetall<Record<string, number>>(k.misses); // { "台中": 12, "高雄": 3 } or null

    if (!h) {
      out.push(`slot ${slot}: no misses`);
      continue;
    }

    const [q] = await db
      .select({ id: questions.id })
      .from(questions)
      .where(and(eq(questions.date, date), eq(questions.slot, slot)));
    if (!q) {
      await redis.del(k.misses);
      out.push(`slot ${slot}: no question`);
      continue;
    }

    const rows = Object.entries(h).map(([guess, count]) => ({
      qid: q.id,
      guess: guess,
      count: Number(count),
    }));

    await db
      .insert(misses)
      .values(rows)
      .onConflictDoUpdate({
        target: [misses.qid, misses.guess], // ON CONFLICT (question_id, guess)
        set: { count: sql`${misses.count} + excluded.count` }, // DO UPDATE SET count = misses.count + excluded.count
      });

    await redis.del(k.misses);
    out.push(`slot ${slot}: ${rows.length} misses saved`);
  }

  return out;
}

export { flushMisses };
