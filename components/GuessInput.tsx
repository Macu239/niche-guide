"use client";
import {
  useState,
  useEffect,
  useEffectEvent,
  useRef,
  type ReactNode,
} from "react";
import type { GuessResponse, Accepted } from "@/app/api/guess/route";
import { QUESTION_SECONDS } from "@/lib/keys";

type Msg =
  | { kind: "hint" }
  | { kind: "miss" }
  | { kind: "confirm"; canonical: string; typed: string }
  | { kind: "limit" }
  | { kind: "error" }
  | { kind: "joke"; canonical: string };

const LIMIT_PAUSE_MS = 3000;

/**
 * Timer, input, message line and auto-submit for one question.
 * Reports exactly once per question: onAccepted with the answer, or onTimeUp with whatever was in the box.
 * @param slot - Which of the day's questions this input answers.
 * @param deadline - When this question's time runs out (ms timestamp, saved by Game).
 * @param counter - The question count shown beside the timer, e.g. 「第 2 / 3 題」.
 * @param prompt - The question itself, rendered between the timer and the input.
 * @param onAccepted - Called with the accepted answer.
 * @param onTimeUp - Called with the box's text when time runs out with no valid answer.
 */
export default function GuessInput({
  slot,
  deadline,
  counter,
  prompt,
  onAccepted,
  onTimeUp,
}: {
  slot: number;
  deadline: number;
  counter: string;
  prompt: ReactNode;
  onAccepted: (r: Accepted) => void;
  onTimeUp: (last: string) => void;
}) {
  const [text, setText] = useState("");
  const [msg, setMsg] = useState<Msg>({ kind: "hint" });
  const [loading, setLoading] = useState(false);
  const [pausedUntil, setPausedUntil] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const busy = useRef(false); // a request is on its way
  const done = useRef(false); // this question already reported to Game

  /**
   * Reports the final result to Game, at most once.
   * @param r - The accepted answer, or null when time ran out.
   * @param last - The box's text at that moment.
   */
  function finish(r: Accepted | null, last = "") {
    if (done.current) return;
    done.current = true;
    if (r) onAccepted(r);
    else onTimeUp(last.trim());
  }

  /**
   * Sends one guess to the server.
   * @param guess - The text to check.
   * @returns The server's verdict, or null if the request failed or was rate limited.
   */
  async function send(guess: string): Promise<GuessResponse | null> {
    try {
      const res = await fetch("/api/guess", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ guess, slot }),
      });
      if (res.status === 429) {
        setMsg({ kind: "limit" });
        setPausedUntil(Date.now() + LIMIT_PAUSE_MS);
        return null;
      }
      if (!res.ok) throw new Error(`Request failed: ${res.status}`);
      const data: { ok: true; details: GuessResponse } = await res.json();
      return data.details;
    } catch (error) {
      if (error instanceof Error) console.error(error.message);
      setMsg({ kind: "error" });
      return null;
    }
  }

  /**
   * Submits a guess. Once time is up, any answer is final:
   * a 「你是說 X 嗎？」 match is accepted as X, anything else scores 0.
   * @param input - The text in the input box.
   * @param auto - True when the timer submitted it.
   */
  async function submit(input: string, auto = false) {
    if (input.trim() === "" || busy.current || done.current) return;
    if (!auto && Date.now() < pausedUntil) return;
    busy.current = true;
    setLoading(true);
    try {
      const d = await send(input);
      if (d?.status === "accepted") return finish(d);

      // time ran out while this request was on its way, or the timer sent it
      if (auto || Date.now() >= deadline) {
        if (d?.status === "confirm") {
          const again = await send(d.canonical); // the canonical name is an exact match
          return finish(again?.status === "accepted" ? again : null, input);
        }
        return finish(null, input);
      }

      if (d?.status === "wrong") {
        setMsg({ kind: "miss" });
        setText("");
      } else if (d?.status === "joke") {
        setMsg({ kind: "joke", canonical: d.canonical });
        setText("");
      } else if (d?.status === "confirm") {
        setMsg({ kind: "confirm", canonical: d.canonical, typed: input });
        setText(d.canonical);
      }
    } finally {
      busy.current = false;
      setLoading(false);
    }
  }

  // reads the latest text on every tick without restarting the interval
  const onTick = useEffectEvent(() => {
    const t = Date.now();
    setNow(t);
    if (t < deadline || done.current || busy.current) return; // busy: that request finishes the question
    if (text.trim() === "") finish(null);
    else void submit(text, true);
  });

  useEffect(() => {
    const id = setInterval(() => onTick(), 250);
    return () => clearInterval(id);
  }, []);

  /**
   * Submits on Enter, but not while an IME (注音) is still picking characters.
   * @param e - The key event.
   */
  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key !== "Enter") return;
    if (e.nativeEvent.isComposing || e.keyCode === 229) return;
    void submit(text);
  }

  const secondsLeft = Math.max(0, Math.ceil((deadline - now) / 1000));
  const paused = now < pausedUntil;
  const isError = msg.kind === "limit" || msg.kind === "error";

  return (
    <div className="guess">
      <div className="timer">
        <span className="muted">{counter}</span>
        <strong>剩 {secondsLeft} 秒</strong>
      </div>
      <div
        role="progressbar"
        aria-label="剩餘時間"
        aria-valuemin={0}
        aria-valuemax={QUESTION_SECONDS}
        aria-valuenow={secondsLeft}
        className="timer-bar"
      >
        <div
          className="timer-bar__fill"
          style={{ width: `${(secondsLeft / QUESTION_SECONDS) * 100}%` }}
        />
      </div>

      {prompt}

      <label htmlFor={`guess-${slot}`} className="answer-label">
        你的答案
      </label>
      <div className="answer-row">
        <input
          id={`guess-${slot}`}
          value={text}
          enterKeyHint="send"
          autoComplete="off"
          placeholder="輸入後按 Enter"
          aria-invalid={isError}
          onKeyDown={handleKeyDown}
          onChange={(e) => setText(e.target.value)}
          className="answer-box"
        />
        <button
          type="button"
          onClick={() => void submit(text)}
          disabled={loading || paused}
          className="btn btn--send"
        >
          {msg.kind === "confirm" ? "確認" : loading ? "送出中" : "送出"}
        </button>
      </div>

      <div aria-live="polite" className="message">
        {msg.kind === "hint" && (
          <p className="muted">答錯不扣分，可以一直試。</p>
        )}
        {msg.kind === "miss" && (
          <p>
            <strong>不在答案中</strong>
            <br />
            <span className="muted">這次不算，換一個再試。</span>
          </p>
        )}
        {msg.kind === "confirm" && (
          <p>
            你是說 <strong>{msg.canonical}</strong> 嗎？
            <br />
            <span className="message__sub">
              你輸入的是「{msg.typed}」。按確認送出，或直接改掉。
            </span>
          </p>
        )}
        {msg.kind === "limit" && (
          <p role="alert" className="message--alert">
            <strong>太快了，休息一下</strong>
            <br />
            <span className="message__sub">
              送出鍵 3 秒後恢復。計時沒有暫停。
            </span>
          </p>
        )}
        {msg.kind === "error" && (
          <p role="alert" className="message--alert">
            <strong>發生錯誤，請再試一次</strong>
          </p>
        )}
        {msg.kind === "joke" && (
          <p className="message--joke">
            <strong>{msg.canonical}</strong>？ 蠻好笑，但這題不算
            <br />
            <span className="message__sub">
              {/* e.g. 換一個認真的答案，時間還在跑。 */}
            </span>
          </p>
        )}
      </div>
    </div>
  );
}
