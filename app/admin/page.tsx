// app/admin/page.tsx
import { db } from "@/lib/db";
import { questions, answers, misses } from "@/lib/schema";
import { Suspense } from "react";
import { connection } from "next/server";
import { toggleApproved, ignoreMiss, aliasMiss } from "./action";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { isAdmin } from "@/lib/admin-auth";
import { and, desc, eq, gte } from "drizzle-orm";

const MIN_COUNT = 1; // raise later after real misses counts.

async function QuestionList() {
  if (!isAdmin((await headers()).get("authorization"))) notFound();
  await connection(); // "this part runs per request", so new Date() is the real today
  const qs = await db.select().from(questions).orderBy(questions.date);
  const allAnswers = await db.select().from(answers).orderBy(answers.id);
  const allMissInputs = await db
    .select()
    .from(misses)
    .where(and(eq(misses.verdict, "pending"), gte(misses.count, MIN_COUNT)))
    .orderBy(desc(misses.count));

  const byQuestion = new Map<number, (typeof allAnswers)[number][]>(); // explaine the syntax of this line
  for (const a of allAnswers) {
    const list = byQuestion.get(a.qid) ?? [];
    list.push(a);
    byQuestion.set(a.qid, list);
  }

  const byQuestionMiss = new Map<number, (typeof allMissInputs)[number][]>();
  for (const m of allMissInputs) {
    const list = byQuestionMiss.get(m.qid) ?? [];
    list.push(m);
    byQuestionMiss.set(m.qid, list);
  }

  if (qs.length === 0) return <p>沒有題目</p>;
  return (
    <>
      {qs.map((q) => (
        <section key={q.id}>
          <h2>
            {q.text} | {q.date ?? "unscheduled"} slot {q.slot ?? "-"}
          </h2>
          <ul>
            {(byQuestion.get(q.id) ?? []).map((a) => (
              <li key={a.id}>
                {a.canonical} | prior {a.prior} | count {a.count}
                <form action={toggleApproved}>
                  <input type="hidden" name="id" value={a.id} />
                  <button type="submit">
                    {a.approved ? "✓ approved" : "approve"}
                  </button>
                </form>
              </li>
            ))}
          </ul>
          {(byQuestionMiss.get(q.id) ?? []).length > 0 && (
            <ul>
              {(byQuestionMiss.get(q.id) ?? []).map((m) => (
                <li key={m.id}>
                  {m.guess} × {m.count}
                  <form action={ignoreMiss}>
                    <input type="hidden" name="id" value={m.id} />
                    <button type="submit">忽略</button>
                  </form>
                  <form action={aliasMiss}>
                    <input type="hidden" name="missId" value={m.id} />
                    <select name="aid" aria-label={`${m.guess} 是哪個答案的別名`}>
                      {(byQuestion.get(q.id) ?? []).map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.canonical}
                        </option>
                      ))}
                    </select>
                    <button type="submit">加為別名</button>
                  </form>
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}
    </>
  );
}

export default async function AdminPage() {
  return (
    <main>
      <Suspense fallback={<p>載入中…</p>}>
        <QuestionList />
      </Suspense>
    </main>
  );
}
