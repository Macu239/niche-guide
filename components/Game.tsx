"use client";
import { useState, useEffect } from "react";
import GuessInput from "./GuessInput";
import Finished from "./Finished";
import type { Accepted } from "@/app/api/guess/route";
import { QUESTION_SECONDS } from "@/lib/keys";

type Saved = {
  current: number;
  results: (Accepted | null)[];
  deadline: number;
};

/**
 * Reads today's saved progress from localStorage. Browser only: Game is
 * rendered through GameClient (ssr: false), so this never runs on the server.
 * @param date - The Taipei date, part of the storage key.
 * @returns The saved progress, or null if there is none or it is unreadable.
 */
function loadSaved(date: string): Saved | null {
  const raw = localStorage.getItem(`game:${date}`);
  if (raw === null) return null;

  try {
    return JSON.parse(raw) as Saved;
  } catch {
    return null;
  }
}

export default function Game({
  questions,
  date,
}: {
  questions: { slot: number; text: string }[];
  date: string;
}) {
  const [current, setCurrent] = useState(() => loadSaved(date)?.current ?? 0);
  const [results, setResults] = useState<(Accepted | null)[]>(
    () => loadSaved(date)?.results ?? [],
  );
  const [deadline, setDeadline] = useState(
    () => loadSaved(date)?.deadline ?? Date.now() + QUESTION_SECONDS * 1000,
  );
  useEffect(() => {
    localStorage.setItem(
      `game:${date}`,
      JSON.stringify({ current, results, deadline }),
    );
  }, [date, current, results, deadline]);

  /**
   * Stores this question's result, only if it has none yet, so a late
   * second report can never shift the later questions' results.
   * @param r - The accepted answer, or null when time ran out.
   */
  function record(r: Accepted | null) {
    setResults((prev) => (prev.length === current ? [...prev, r] : prev));
  }

  // finished: checked first, because questions[current] does not exist past the last one
  if (current === questions.length) {
    const total = results.reduce((sum, x) => sum + (x?.points ?? 0), 0);
    return <Finished total={total} />;
  }

  const q = questions[current];
  const r = results[current]; // undefined: still playing; null: time ran out

  if (r !== undefined) {
    return (
      <div>
        <p>
          {r === null
            ? "時間到！0 分"
            : `${r.canonical}：${r.points} 分（${r.tier}）`}
        </p>
        <button
          autoFocus
          onClick={() => {
            setCurrent((c) => c + 1);
            setDeadline(Date.now() + QUESTION_SECONDS * 1000);
          }}
        >
          {current + 1 < questions.length ? "下一題" : "看結果"}
        </button>
      </div>
    );
  }

  return (
    <div>
      <p>
        第 {current + 1} / {questions.length} 題
      </p>
      <h3>{q.text}</h3>
      <GuessInput
        key={current}
        slot={q.slot}
        deadline={deadline}
        onAccepted={record}
        onTimeUp={() => record(null)}
      />
    </div>
  );
}
