import { and, eq, isNull, exists, count, sql } from "drizzle-orm";
import { db } from "./db";
import { questions, answers } from "./schema";
import { SLOTS } from "./keys";

const LOW_POOL = SLOTS * 3; // under 3 days of questions left

// not currently scheduled, and at least one answer approved: safe to put in a slot
const unusedAndReady = and(
  isNull(questions.date),
  exists(
    db
      .select()
      .from(answers)
      .where(and(eq(questions.id, answers.qid), eq(answers.approved, true))),
  ),
);

/**
 * Gives every empty slot of a day a random unused, ready question.
 * Slots already scheduled (by hand or an earlier run) are left alone,
 * so running it twice changes nothing.
 * @param date - The Taipei date (YYYY-MM-DD) to fill.
 * @returns One message per slot, plus a warning when the pool runs low.
 */
export async function fillEmptySlots(date: string): Promise<string[]> {
  const rows = await db
    .select({ slot: questions.slot })
    .from(questions)
    .where(eq(questions.date, date));

  const takenSlots = new Set(rows.map((r) => r.slot));

  const out: string[] = [];
  for (let slot = 1; slot <= SLOTS; slot++) {
    if (takenSlots.has(slot)) {
      out.push(`slot ${slot}: taken`);
    } else {
      const pick = await selectQuestion();
      if (!pick) {
        out.push(`slot ${slot}: no questions left`);
      } else {
        await db
          .update(questions)
          .set({ date: date, slot: slot })
          .where(and(eq(questions.id, pick.id), isNull(questions.date)));
        out.push(`slot ${slot}: ${pick.text}`);
      }
    }
  }

  const [{ n }] = await db
    .select({ n: count() })
    .from(questions)
    .where(and(unusedAndReady, isNull(questions.lastPlayed)));
  if (n < LOW_POOL) out.push(`warning: only ${n} unused questions left`);

  return out;
}

/**
 * Picks one never-played first, then the least recently played, ready question.
 * @returns The question's id and text, or undefined when none are left.
 */
async function selectQuestion() {
  const [pick] = await db
    .select({ id: questions.id, text: questions.text })
    .from(questions)
    .where(unusedAndReady)
    .orderBy(sql`${questions.lastPlayed} asc nulls first`, sql`random()`)
    .limit(1);

  return pick;
}

/**
 * Single update in database to release those old questions.
 */
export async function releaseOld(date: string): Promise<string[]> {
  const rows = await db
    .update(questions)
    .set({ lastPlayed: sql`${questions.date}`, date: null, slot: null })
    .where(sql`${questions.date} <= ${date}::date - 7`)
    .returning({ id: questions.id, text: questions.text });

  return rows.map((r) => `released: ${r.text}`);
}
