import type { Entry } from "@/scripts/export-misses.mts";
import { readFileSync } from "node:fs";
import { client, db } from "@/lib/db";
import { misses, answers, aliases } from "@/lib/schema";
import { eq, and, sql } from "drizzle-orm";
import { toPinyin } from "@/lib/pinyin";
import { normalize } from "@/lib/normalize";
type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
/** Adds one alias to an answer; an existing alias is left as is. */
async function addAlias(tx: Tx, aid: number, qid: number, text: string) {
  const n = normalize(text);
  await tx
    .insert(aliases)
    .values({ aid, qid, alias: text, normalized: n, pinyin: toPinyin(n) })
    .onConflictDoNothing();
}

const file: Entry[] = JSON.parse(
  readFileSync("data/review/misses.json", "utf8"),
);
const pending = new Set(
  (
    await db
      .select({ id: misses.id })
      .from(misses)
      .where(eq(misses.verdict, "pending"))
  ).map((m) => m.id),
);

for (const q of file) {
  try {
    await db.transaction(async (tx) => {
      //prior sum check
      const [{ s }] = await tx
        .select({ s: sql<number>`coalesce(sum(${answers.prior}), 0)` })
        .from(answers)
        .where(and(eq(answers.qid, q.qid), eq(answers.approved, true)));
      const newPriors = new Map<string, number>();
      for (const m of q.misses) {
        if (m.decision?.type === "new")
          newPriors.set(m.decision.canonical, m.decision.prior);
      }

      const EPS = 1e-9;
      const total =
        Number(s) + [...newPriors.values()].reduce((a, b) => a + b, 0);
      if (total > 1 + EPS)
        throw new Error(`priors would sum to ${total.toFixed(3)}`);
      const created = new Map<string, number>();
      //aliases
      for (const m of q.misses) {
        if (!pending.has(m.id) || m.decision === null) continue;

        const d = m.decision;
        switch (d.type) {
          case "alias":
            await addAlias(tx, d.aid, q.qid, m.guess);
            await tx
              .update(misses)
              .set({ verdict: "approved" })
              .where(eq(misses.id, m.id));
            break;
          case "new": {
            let aid = created.get(d.canonical);
            if (aid === undefined) {
              //checking inside the database
              const [found] = await tx
                .select({ id: answers.id })
                .from(answers)
                .where(
                  and(
                    eq(answers.qid, q.qid),
                    eq(answers.canonical, d.canonical),
                  ),
                );

              //if not in database
              aid =
                found?.id ??
                (
                  await tx
                    .insert(answers)
                    .values({
                      qid: q.qid,
                      canonical: d.canonical,
                      prior: d.prior,
                      approved: true,
                    })
                    .returning({ id: answers.id })
                )[0].id;
              created.set(d.canonical, aid);
            }
            //run eveytime even if the canonical itself, wont hurt
            await addAlias(tx, aid, q.qid, d.canonical);
            await addAlias(tx, aid, q.qid, m.guess);
            await tx
              .update(misses)
              .set({ verdict: "approved" })
              .where(eq(misses.id, m.id));

            break;
          }
          case "joke": {
            const [found] = await tx
              .select({ id: answers.id })
              .from(answers)
              .where(
                and(eq(answers.qid, q.qid), eq(answers.canonical, m.guess)),
              );
            const aid =
              found?.id ??
              (
                await tx
                  .insert(answers)
                  .values({
                    qid: q.qid,
                    canonical: m.guess,
                    prior: 0,
                    approved: true,
                    joke: true,
                  })
                  .returning({ id: answers.id })
              )[0].id;

            await addAlias(tx, aid, q.qid, m.guess);
            await tx
              .update(misses)
              .set({ verdict: "approved" })
              .where(eq(misses.id, m.id));
            break;
          }
          case "reject":
            await tx
              .update(misses)
              .set({ verdict: "rejected" })
              .where(eq(misses.id, m.id));
            break;
        }
      }
    });
  } catch (err) {
    console.error(
      `question ${q.qid} skipped:`,
      err instanceof Error ? err.message : err,
    );
  }
}

await client.end();
