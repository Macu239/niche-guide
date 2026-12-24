import { eq, desc, inArray } from "drizzle-orm";
import { writeFileSync, mkdirSync } from "node:fs";
import { db, client } from "@/lib/db"; // client: to close the connection at the end
import { misses, questions, answers } from "@/lib/schema";

export type Decision =
  | { type: "alias"; aid: number; note?: string }
  | { type: "new"; canonical: string; prior: number; note?: string }
  | { type: "joke"; note?: string }
  | { type: "reject"; note?: string };

export type ReviewMiss = {
  id: number;
  guess: string;
  count: number;
  decision: Decision | null;
};

export type Entry = {
  qid: number;
  question: string;
  answers: { id: number; canonical: string }[];
  misses: ReviewMiss[];
};

const rows = await db
  .select({
    id: misses.id,
    qid: misses.qid,
    text: questions.text,
    guess: misses.guess,
    count: misses.count,
  })
  .from(misses)
  .innerJoin(questions, eq(misses.qid, questions.id))
  .where(eq(misses.verdict, "pending"))
  .orderBy(misses.qid, desc(misses.count));

if (rows.length === 0) {
  console.log("no pending misses");
  await client.end();
  process.exit(0);
}

const qids = [...new Set(rows.map((m) => m.qid))];
const ans = await db
  .select({ id: answers.id, qid: answers.qid, canonical: answers.canonical })
  .from(answers)
  .where(inArray(answers.qid, qids));
const byQ = new Map<number, Entry>();

for (const m of rows) {
  if (!byQ.has(m.qid))
    byQ.set(m.qid, { qid: m.qid, question: m.text, answers: [], misses: [] });
  byQ
    .get(m.qid)!
    .misses.push({ id: m.id, guess: m.guess, count: m.count, decision: null });
}

for (const a of ans) {
  byQ.get(a.qid)!.answers.push({ id: a.id, canonical: a.canonical });
}

mkdirSync("data/review", { recursive: true });

writeFileSync(
  "data/review/misses.json",
  JSON.stringify([...byQ.values()], null, 2),
);

await client.end();
