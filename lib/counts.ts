import { qkeys, SLOTS } from "./keys";
import { db } from "./db";
import { answers } from "./schema";
import { eq, sql } from "drizzle-orm";
import { redis } from "./redis";

/**
 * Adds one day's answer counts from Redis to answers.count in Postgres.
 * Only for a finished day (yesterday): the live game scores guesses from today's Redis counts,
 * so flushing today would reset every answer's rarity mid-day.
 * @param date - The Taipei date (YYYY-MM-DD) whose counts to save.
 * @returns One report line per slot.
 */
async function flushCounts(date: string): Promise<string[]> {
  const out: string[] = [];
  for (let slot = 1; slot <= SLOTS; slot++) {
    const k = qkeys(date, slot);
    const h = await redis.hgetall<Record<string, number>>(k.count); // answer id -> times picked, { "9": 3, "10": 1 } or null

    if (!h) {
      out.push(`slot ${slot}: no answer counts`);
      continue;
    } //happens whenever nobody got an answer accepted on that slot

    await db.transaction(async (tx) => {
      for (const [id, c] of Object.entries(h)) {
        await tx
          .update(answers)
          .set({ count: sql`${answers.count} + ${Number(c)}` }) // add to the stored value, don't overwrite it
          .where(eq(answers.id, Number(id)));
      }
    });
    await redis.del(k.count);
    out.push(`slot ${slot}: ${Object.keys(h).length} answers updated`);
  }
  return out;
}

export { flushCounts };
