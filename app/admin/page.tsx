// app/admin/page.tsx
import { db } from "@/lib/db";
import { questions, answers, misses, dailyStats } from "@/lib/schema";
import { Suspense } from "react";
import { connection } from "next/server";
import { toggleApproved, ignoreMiss, aliasMiss } from "./action";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { isAdmin } from "@/lib/admin-auth";
import { addDays, todayTaipei } from "@/lib/date";
import { and, desc, eq, gte } from "drizzle-orm";

const MIN_COUNT = 1; // raise later after real misses counts.
const STATS_DAYS = 14; // rows in the 玩家 table

type Question = typeof questions.$inferSelect;
type Answer = typeof answers.$inferSelect;
type Miss = typeof misses.$inferSelect;

/**
 * Groups rows into a Map by one numeric key.
 * @param rows - The rows to group.
 * @param key - Picks the group key of a row.
 * @returns A Map from key to the rows with that key, in their original order.
 */
function groupBy<T>(rows: T[], key: (row: T) => number): Map<number, T[]> {
  const map = new Map<number, T[]>();
  for (const row of rows) {
    const list = map.get(key(row)) ?? [];
    list.push(row);
    map.set(key(row), list);
  }
  return map;
}

/**
 * Names a day relative to today, for the group heading.
 * @param date - The day, YYYY-MM-DD.
 * @param today - Today in Taipei, YYYY-MM-DD.
 * @returns 今天, 已過 or 未來.
 */
function dayLabel(date: string, today: string): string {
  if (date === today) return "今天";
  return date < today ? "已過" : "未來";
}

/**
 * One question: its answers as a ruled table, then its pending misses.
 * @param props.q - The question.
 * @param props.answerList - Its answers.
 * @param props.missList - Its pending misses.
 */
function QuestionBlock({
  q,
  answerList,
  missList,
}: {
  q: Question;
  answerList: Answer[];
  missList: Miss[];
}) {
  const approved = answerList.filter((a) => a.approved).length;
  return (
    <article className="admin-q">
      <header className="admin-q__head">
        <span className="admin-q__slot">{q.slot ? `第 ${q.slot} 題` : `#${q.id}`}</span>
        <h3 className="admin-q__text">{q.text}</h3>
        <p className="admin-q__meta">
          核准 {approved} / {answerList.length}
          {missList.length > 0 && <> · 待處理 {missList.length}</>}
        </p>
      </header>

      <table className="admin-table">
        <thead>
          <tr>
            <th scope="col">答案</th>
            <th scope="col" className="num">先驗</th>
            <th scope="col" className="num">次數</th>
            <th scope="col" className="admin-table__action">狀態</th>
          </tr>
        </thead>
        <tbody>
          {answerList.map((a) => (
            <tr key={a.id}>
              <td>{a.canonical}</td>
              <td className="num">{a.prior}</td>
              <td className="num">{a.count}</td>
              <td className="admin-table__action">
                <form action={toggleApproved}>
                  <input type="hidden" name="id" value={a.id} />
                  <button
                    type="submit"
                    className="admin-toggle"
                    aria-pressed={a.approved}
                    aria-label={`${a.canonical}：${a.approved ? "已核准，按下取消" : "未核准，按下核准"}`}
                  >
                    {a.approved ? "已核准" : "核准"}
                  </button>
                </form>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {missList.length > 0 && (
        <div className="admin-misses">
          <h4 className="admin-misses__title">沒對上的答案</h4>
          <ul>
            {missList.map((m) => (
              <li key={m.id} className="admin-miss">
                <span className="admin-miss__guess">
                  {m.guess} <span className="muted">× {m.count}</span>
                </span>
                <form action={aliasMiss} className="admin-miss__alias">
                  <input type="hidden" name="missId" value={m.id} />
                  <select
                    name="aid"
                    required
                    defaultValue=""
                    className="admin-select"
                    aria-label={`${m.guess} 是哪個答案的別名`}
                  >
                    <option value="" disabled>
                      選擇答案
                    </option>
                    {answerList.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.canonical}
                      </option>
                    ))}
                  </select>
                  <button type="submit" className="admin-btn">
                    加為別名
                  </button>
                </form>
                <form action={ignoreMiss}>
                  <input type="hidden" name="id" value={m.id} />
                  <button type="submit" className="admin-btn admin-btn--quiet">
                    忽略
                  </button>
                </form>
              </li>
            ))}
          </ul>
        </div>
      )}
    </article>
  );
}

/**
 * The last STATS_DAYS rows of daily_stats, newest first. 回訪率 = returned / the day before's finishers,
 * a dash when the day before has no row or no finishers.
 */
async function DailyStatsTable() {
  if (!isAdmin((await headers()).get("authorization"))) notFound();
  await connection();
  // one extra row, so the oldest shown day still has its day before
  const rows = await db.select().from(dailyStats).orderBy(desc(dailyStats.date)).limit(STATS_DAYS + 1);
  if (rows.length === 0) return <p className="muted">還沒有每日數據</p>;

  const finishersOn = new Map(rows.map((r) => [r.date, r.finishers]));

  return (
    <table className="admin-table admin-stats__table">
      <thead>
        <tr>
          <th scope="col">日期</th>
          <th scope="col" className="num">玩完</th>
          <th scope="col" className="num">前一天也玩</th>
          <th scope="col" className="num">回訪率</th>
        </tr>
      </thead>
      <tbody>
        {rows.slice(0, STATS_DAYS).map((r) => {
          const prev = finishersOn.get(addDays(r.date, -1));
          return (
            <tr key={r.date}>
              <td>{r.date}</td>
              <td className="num">{r.finishers}</td>
              <td className="num">{r.returned}</td>
              <td className="num">{prev ? `${Math.round((r.returned / prev) * 100)}%` : "—"}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/**
 * Loads every question with its answers and pending misses, grouped by day (newest first),
 * unscheduled questions last. Days from today on, and days with pending misses, start open.
 */
async function QuestionList() {
  if (!isAdmin((await headers()).get("authorization"))) notFound();
  await connection(); // "this part runs per request", so new Date() is the real today
  const qs = await db.select().from(questions).orderBy(questions.date, questions.slot);
  const allAnswers = await db.select().from(answers).orderBy(answers.id);
  const allMissInputs = await db
    .select()
    .from(misses)
    .where(and(eq(misses.verdict, "pending"), gte(misses.count, MIN_COUNT)))
    .orderBy(desc(misses.count));

  if (qs.length === 0) return <p className="muted">沒有題目</p>;

  const byQuestion = groupBy(allAnswers, (a) => a.qid);
  const byQuestionMiss = groupBy(allMissInputs, (m) => m.qid);
  const today = todayTaipei();

  // date -> its questions (already sorted by slot); null date = unscheduled
  const byDate = new Map<string | null, Question[]>();
  for (const q of qs) {
    const list = byDate.get(q.date) ?? [];
    list.push(q);
    byDate.set(q.date, list);
  }
  const dates = [...byDate.keys()]
    .filter((d): d is string => d !== null)
    .sort()
    .reverse();
  const groups: (string | null)[] = byDate.has(null) ? [...dates, null] : dates;

  const pendingTotal = allMissInputs.length;

  return (
    <>
      <p className="admin-summary">
        {qs.length} 題 · {dates.length} 天已排程 · 待處理 {pendingTotal}
      </p>
      {groups.map((d) => {
        const list = byDate.get(d) ?? [];
        const pending = list.reduce((n, q) => n + (byQuestionMiss.get(q.id)?.length ?? 0), 0);
        const open = d === null || d >= today || pending > 0;
        return (
          <details key={d ?? "unscheduled"} className="admin-day" open={open}>
            <summary className="admin-day__head">
              <span className="admin-day__date">{d ?? "未排程"}</span>
              {d && <span className="muted">{dayLabel(d, today)}</span>}
              <span className="admin-day__meta">
                {list.length} 題{pending > 0 && <> · 待處理 {pending}</>}
              </span>
            </summary>
            {list.map((q) => (
              <QuestionBlock
                key={q.id}
                q={q}
                answerList={byQuestion.get(q.id) ?? []}
                missList={byQuestionMiss.get(q.id) ?? []}
              />
            ))}
          </details>
        );
      })}
    </>
  );
}

/**
 * The admin page: the daily player counts, then a review list of every question, its answers and its pending misses.
 */
export default async function AdminPage() {
  return (
    <main className="page page--wide admin">
      <header className="site-header">
        <span className="site-header__name">小眾生存指南 · 管理</span>
      </header>
      <section className="admin-stats" aria-labelledby="admin-stats-title">
        <h2 id="admin-stats-title" className="admin-stats__title">
          玩家 · 最近 {STATS_DAYS} 天
        </h2>
        <Suspense fallback={<p className="muted">載入中…</p>}>
          <DailyStatsTable />
        </Suspense>
      </section>
      <Suspense fallback={<p className="muted">載入中…</p>}>
        <QuestionList />
      </Suspense>
    </main>
  );
}
