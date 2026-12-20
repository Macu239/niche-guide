"use client";
import type { DayQuestion, Outcome } from "@/lib/progress";
import { outcomeTier } from "@/lib/progress";
import { TIER_INFO } from "@/lib/tiers";
import TrailStrip from "./trail/TrailStrip";

/**
 * The points screen. Reads top to bottom in order of importance:
 * answer → tier and points as one line → share → strip (the walker walks there).
 * The reveal order (tier, then points, then the walk) is CSS animation timed by the --t-* variables
 * in app/globals.css; reduced motion sets them to 0, so the end state shows at once.
 * 下一題 works at any moment.
 * @param question - The question just answered.
 * @param outcome - What happened on it.
 * @param earlier - Tiers of the questions before this one.
 * @param runningTotal - Points so far today, including this question.
 * @param remaining - Questions left after this one.
 * @param onNext - Goes to the next question or the results.
 */
export default function ScoreReveal({
  question,
  outcome,
  earlier,
  runningTotal,
  remaining,
  onNext,
}: {
  question: DayQuestion;
  outcome: Outcome;
  earlier: number[];
  runningTotal: number;
  remaining: number;
  onNext: () => void;
}) {
  const tier = outcomeTier(outcome);
  const accepted = outcome && outcome.status === "accepted" ? outcome : null;
  const stripLabel =
    tier >= 0
      ? `第 ${earlier.length + 1} 題走到了${TIER_INFO[tier].env}（${TIER_INFO[tier].name}）`
      : `第 ${earlier.length + 1} 題時間到，留在起點`;

  return (
    <section className="reveal" aria-labelledby="answer">
      <p className="reveal__question">{question.text}</p>
      {accepted ? (
        <>
          <h2 id="answer" className="reveal__answer">
            {accepted.canonical}
          </h2>
          <div className="reveal__score">
            <span className="reveal__tier">
              {TIER_INFO[tier].name}
              <span className="reveal__env"> · {TIER_INFO[tier].env}</span>
            </span>
            <span className="reveal__points">+{accepted.points} 分</span>
          </div>
          <p className="reveal__share">到目前為止，{TIER_INFO[tier].share} 的玩家這樣答</p>
        </>
      ) : (
        <>
          <h2 id="answer" className="reveal__answer">
            時間到
          </h2>
          <p className="reveal__note">
            {outcome?.status === "timeout" && outcome.last ? `最後輸入的「${outcome.last}」不在答案中。` : ""}這題留在起點。
          </p>
          <div className="reveal__score">
            <span className="reveal__nothing">沒有前進</span>
            <span className="reveal__zero">0</span>
          </div>
        </>
      )}

      <div className="reveal__strip">
        <TrailStrip earlier={earlier} current={tier} walk label={stripLabel} />
      </div>

      <div className="spacer" />
      <p className="reveal__total">
        {remaining > 0 ? `目前 ${runningTotal} 分 · 還有 ${remaining} 題` : `今日 ${runningTotal} 分 · 都答完了`}
      </p>
      <button type="button" autoFocus onClick={onNext} className="btn">
        {remaining > 0 ? "下一題" : "看今天的路線"}
      </button>
    </section>
  );
}
