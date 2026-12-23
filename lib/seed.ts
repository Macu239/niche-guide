import { and, eq } from "drizzle-orm";
import { db } from "./db";
import { redis } from "./redis";
import { questions, answers, aliases } from "./schema";
import { qkeys, dkeys, TTL, SLOTS } from "./keys";
import { MAX_POINTS } from "./score";
import { makeBots } from "./bots";

/**
 * Removes every Redis key of one slot, so an empty slot can't keep stale data.
 * @param k - The slot's keys from qkeys().
 */
async function clearSlot(k: ReturnType<typeof qkeys>) {
  await redis.del(
    k.text,
    k.aliases,
    k.canonical,
    k.prior,
    k.pinyin,
    k.count,
    k.total,
    k.jokes,
  );
}

/**
 * Copies one scheduled question and its approved answers from Postgres into Redis.
 * Clears the slot instead when there is nothing valid to seed.
 * Live counts survive a reseed of the same question.
 * @param date - The Taipei date (YYYY-MM-DD).
 * @param slot - Which of the day's questions (1..SLOTS).
 * @returns A one-line report of what happened.
 */
export async function seedSlot(date: string, slot: number): Promise<string> {
  const aliasObj: Record<string, string> = {};
  const pinyinObj: Record<string, string> = {};
  const canonicalObj: Record<string, string> = {};
  const priorObj: Record<string, number> = {};
  const jokeIds: string[] = [];
  const k = qkeys(date, slot);

  const [q] = await db
    .select()
    .from(questions)
    .where(and(eq(questions.date, date), eq(questions.slot, slot))); // get the question for the given date and slot
  if (!q) {
    await clearSlot(k);
    return `no question for ${date} slot ${slot}`;
  }

  const ans = await db
    .select()
    .from(answers)
    .where(and(eq(answers.qid, q.id), eq(answers.approved, true))); //get the approved answers for that question list of objs[{},{}]

  const als = await db.select().from(aliases).where(eq(aliases.qid, q.id)); //get the aliases for that question list of objs[{},{}]

  const EPS = 1e-9;
  const sum = ans.reduce((s, a) => s + a.prior, 0);
  if (sum > 1 + EPS) {
    // in case the answers were edited through the admin panel
    await clearSlot(k);
    return `question ${q.id} has total prior > 1`;
  }

  for (const a of ans) {
    canonicalObj[a.id] = a.canonical;
    priorObj[a.id] = a.prior;
    if (a.joke) jokeIds.push(String(a.id));
  }

  // highest prior first, so a shared pinyin goes to the more common answer
  als.sort((x, y) => (priorObj[y.aid] ?? 0) - (priorObj[x.aid] ?? 0));
  for (const al of als) {
    if (!(String(al.aid) in canonicalObj)) continue; // skip aliases of unapproved answers
    aliasObj[al.normalized] = String(al.aid);
    if (
      al.pinyin &&
      !(al.pinyin in pinyinObj) &&
      /\p{Script=Han}/u.test(al.normalized)
    ) {
      pinyinObj[al.pinyin] = String(al.aid);
    }
  }
  if (Object.keys(aliasObj).length === 0) {
    await clearSlot(k);
    return `no approved answers for question ${q.id}`;
  }

  // seed redis with the question and its answers for the given date and slot
  const tx = redis.multi();
  tx.del(k.text, k.aliases, k.canonical, k.prior, k.pinyin, k.jokes);
  const [first, ...rest] = jokeIds;
  if (first !== undefined) {
    tx.sadd(k.jokes, first, ...rest);
    tx.expire(k.jokes, TTL);
  }
  tx.set(k.text, q.text);
  tx.hset(k.aliases, aliasObj); //plural, multiple aliases can map to the same answer id
  tx.hset(k.canonical, canonicalObj); //singular, only one canonical name per answer id
  tx.hset(k.prior, priorObj); //singular, only one prior per answer id
  tx.hset(k.pinyin, pinyinObj); //one answer id per pinyin; highest prior wins
  // expire in 3 days
  tx.expire(k.text, TTL);
  tx.expire(k.aliases, TTL);
  tx.expire(k.canonical, TTL);
  tx.expire(k.prior, TTL);
  tx.expire(k.pinyin, TTL);
  await tx.exec();

  return `seeded ${k.aliases}: ${Object.keys(aliasObj).length} aliases`;
}

/**
 * Seeds every slot of one day into Redis, then writes the day's baseline bots
 * (makeBots, sized to the slots that actually got a question) to the bots sorted set.
 * Safe to run again: the same date gives the same bots.
 * @param date - The Taipei date (YYYY-MM-DD).
 * @returns One report per slot, then one line for the bots.
 */
export async function seedDay(date: string): Promise<string[]> {
  const out: string[] = [];
  for (let slot = 1; slot <= SLOTS; slot++)
    out.push(await seedSlot(date, slot));

  const textKeys: string[] = [];
  for (let slot = 1; slot <= SLOTS; slot++) {
    textKeys.push(qkeys(date, slot).text);
  }
  const seeded = await redis.exists(...textKeys); // how many slots got a question
  const day = dkeys(date);
  if (!seeded) {
    await redis.del(day.bots);
    out.push("bots: none");
    return out;
  }
  // bots are sized to today's real max: 10 points x the slots that got a question
  const smax = MAX_POINTS * seeded;
  const scores = makeBots(date, smax);
  // [6, 4, ...] -> [{ score: 6, member: "bot:1" }, ...]; split off the first pair,
  // because Upstash's zadd type needs at least one pair as its own argument
  const members = scores.map((s, i) => ({ score: s, member: `bot:${i + 1}` }));
  const [first, ...rest] = members;
  // replace the whole set in one round trip: del first, so a smaller smax leaves no old bots behind
  const tx = redis.multi();
  tx.del(day.bots);
  tx.zadd(day.bots, first, ...rest);
  tx.expire(day.bots, TTL);
  await tx.exec();
  out.push(`bots: ${scores.length} (smax ${smax})`);
  return out;
}
