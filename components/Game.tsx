"use client";
import { useState, useEffect } from "react";
import GuessInput from "./GuessInput";
import ScoreReveal from "./ScoreReveal";
import Results from "./Results";
import TrailStrip from "./trail/TrailStrip";
import Header from "./Header";
import type { Accepted } from "@/app/api/guess/route";
import { QUESTION_SECONDS } from "@/lib/keys";
import {
  loadDay,
  saveDay,
  outcomeTier,
  type DayQuestion,
  type Outcome,
  mergeResults,
} from "@/lib/progress";
import { TIER_INFO } from "@/lib/tiers";

/**
 * The sentence screen readers hear when a question's result appears.
 * @param o - The question's outcome.
 * @returns For example 「走到了山區，小眾，7 分」.
 */
function resultSentence(o: Outcome): string {
  const t = outcomeTier(o);
  return o && o.status === "accepted"
    ? `走到了${TIER_INFO[t].env}，${TIER_INFO[t].name}，${o.points} 分`
    : "時間到，0 分";
}

/** Runs once, on the first render: localStorage + server → the starting state. */
function initialState(
  questions: DayQuestion[],
  date: string,
  played: Record<number, Accepted>,
) {
  const saved = loadDay(date); // read localStorage once
  const results = mergeResults(
    questions.map((q) => q.slot),
    saved?.results ?? [],
    played,
  );
  const current = Math.min(results.length, saved?.current ?? Infinity);
  const deadline = saved?.deadline ?? Date.now() + QUESTION_SECONDS * 1000;
  return { current, results, deadline };
}

/**
 * Today's game: question → points → … → results. Progress lives in localStorage["game:{date}"] (v2),
 * so a reload keeps the timer and the answers already given.
 * @param questions - Today's questions with their slot and text.
 * @param date - The Taipei date (YYYY-MM-DD).
 */
export default function Game({
  questions,
  date,
  played,
}: {
  questions: DayQuestion[];
  date: string;
  played: Record<number, Accepted>;
}) {
  const [init] = useState(() => initialState(questions, date, played));
  const [current, setCurrent] = useState(init.current);
  const [results, setResults] = useState<Outcome[]>(init.results);
  const [deadline, setDeadline] = useState(init.deadline);

  useEffect(() => {
    // v2 also keeps the question texts, so past days can be shown later
    saveDay(date, { current, results, deadline, questions });
  }, [date, current, results, deadline, questions]);

  /**
   * Stores this question's result, only if it has none yet, so a late
   * second report can never shift the later questions' results.
   * @param r - The accepted answer, or the timeout with the box's last text.
   */
  function record(r: Outcome) {
    setResults((prev) => (prev.length === current ? [...prev, r] : prev));
  }

  // finished: checked first, because questions[current] does not exist past the last one
  if (current >= questions.length) {
    return (
      <main className="page page--wide">
        <Header date={date} />
        <Results date={date} questions={questions} results={results} />
      </main>
    );
  }

  const q = questions[current];
  const r = results[current]; // undefined: still playing
  const earlier = results.slice(0, current).map(outcomeTier);
  const counter = `第 ${current + 1} / ${questions.length} 題`;

  return (
    <main className="page">
      <Header date={date} right={r !== undefined ? counter : undefined} />
      {/* stays mounted between the question and the points screen, so the change is announced */}
      <p aria-live="polite" className="visually-hidden">
        {r !== undefined ? resultSentence(r) : ""}
      </p>
      {r !== undefined ? (
        <ScoreReveal
          key={current}
          question={q}
          outcome={r}
          earlier={earlier}
          runningTotal={results
            .slice(0, current + 1)
            .reduce(
              (s, o) => s + (o && o.status === "accepted" ? o.points : 0),
              0,
            )}
          remaining={questions.length - current - 1}
          onNext={() => {
            setCurrent((c) => c + 1);
            setDeadline(Date.now() + QUESTION_SECONDS * 1000);
          }}
        />
      ) : (
        <>
          <div className="route">
            <div className="route__head">
              <span>你的路線</span>
              <span>柏油路 → 未開發</span>
            </div>
            <TrailStrip
              earlier={earlier}
              showNames={false}
              label={
                earlier.length === 0
                  ? "你的路線：還沒出發"
                  : `你的路線：${earlier.map((t, i) => `第 ${i + 1} 題${t < 0 ? "時間到" : `到了${TIER_INFO[t].env}`}`).join("，")}`
              }
            />
          </div>
          <GuessInput
            key={current}
            slot={q.slot}
            deadline={deadline}
            counter={counter}
            prompt={
              <>
                <h2 className="question">{q.text}</h2>
                <p className="question-hint">
                  任何正確答案都算。越少人想到，走得越深。
                </p>
              </>
            }
            onAccepted={(a: Accepted) => record(a)}
            onTimeUp={(last) => record({ status: "timeout", last })}
          />
          <div className="spacer" />
          <Footer />
        </>
      )}
    </main>
  );
}

/** The credit line under every play screen. */
export function Footer() {
  return <p className="credit">Inspired by Krillion · 非商業學習專案</p>;
}
