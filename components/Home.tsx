"use client";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import TrailMap from "./trail/TrailMap";
import { dayStatus, loadDay, type DayStatus } from "@/lib/progress";
import { TIER_INFO } from "@/lib/tiers";
import { QUESTION_SECONDS, SLOTS } from "@/lib/keys";
import { issueNumber, secondsToTaipeiMidnight, todayTaipei } from "@/lib/date";
import type { Accepted } from "@/app/api/guess/route";

const ZH_NUM = ["零", "一", "二", "三", "四", "五", "六", "七", "八", "九", "十"];

const RULES = [
  "寫出任何正確答案，按 Enter 送出。",
  `答錯不扣分，${QUESTION_SECONDS} 秒內可以一直試。`,
  "越少人答的答案，走得越深：從柏油路一路走進未開發。",
];

/**
 * Subscribes to a one-second tick.
 * @param onTick - Called every second.
 * @returns The unsubscribe function.
 */
function subscribeClock(onTick: () => void): () => void {
  const id = setInterval(onTick, 1000);
  return () => clearInterval(id);
}

/**
 * The current time, in whole seconds so the snapshot stays stable within a second.
 * @returns Seconds since the epoch.
 */
function clockSnapshot(): number {
  return Math.floor(Date.now() / 1000);
}

/**
 * No clock on the server: the first client render matches the server, then the clock starts.
 * @returns null.
 */
function serverNull(): null {
  return null;
}

/**
 * localStorage never changes under this page while it is open, so there is nothing to subscribe to.
 * @returns A no-op unsubscribe.
 */
function subscribeNever(): () => void {
  return () => {};
}

/**
 * Formats whole seconds as HH:MM:SS.
 * @param s - Seconds.
 */
function hms(s: number): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
}

/**
 * The front page: one map, one button. The map is blank before the first question, fills in as the
 * player answers, and shows the whole route once the day is done. The button names what it does.
 * The server renders what it knows (the server's record only); the browser then adds localStorage
 * and the clock, so the first client render always matches the server's HTML.
 * @param date - Today's Taipei date.
 * @param slots - Today's seeded slot numbers; no question texts reach this page.
 * @param played - The server's record of this player's accepted answers, by slot.
 */
export default function Home({
  date,
  slots,
  played,
}: {
  date: string;
  slots: number[];
  played: Record<number, Accepted>;
}) {
  const router = useRouter();
  const [howOpen, setHowOpen] = useState(false);
  const nowSec = useSyncExternalStore(subscribeClock, clockSnapshot, serverNull);
  const hasSaved = useSyncExternalStore(
    subscribeNever,
    () => {
      try {
        return localStorage.getItem(`game:${date}`) !== null;
      } catch {
        return false; // storage blocked: treat the day as not started on this device
      }
    },
    () => false,
  );
  const saved = useMemo(() => {
    if (!hasSaved) return null;
    try {
      return loadDay(date);
    } catch {
      return null;
    }
  }, [hasSaved, date]);

  // the server and the first client render both see no saved day and no clock
  const now = nowSec === null ? 0 : nowSec * 1000;
  const status = dayStatus(saved, played, slots, now);

  // past midnight in Taipei: the page is yesterday's, ask the server for the new day
  const stale = nowSec !== null && todayTaipei() !== date;
  useEffect(() => {
    if (stale) router.refresh();
  }, [stale, router]);

  const [y, m, d] = date.split("-").map(Number);

  return (
    <div className="home">
      <header className="home-head">
        <span>
          第 {issueNumber(date)} 期 · <span className="home-head__year">{y} 年 </span>
          {m} 月 {d} 日
        </span>
      </header>

      <main className="home__body">
        <h1 className="home__title">小眾生存指南</h1>
        <p className="home__tagline">每天{ZH_NUM[SLOTS]}題。越少人想到的答案，走得越深。</p>

        {slots.length === 0 ? (
          <div className="home__empty">
            <h2 className="empty__title">今天沒有題目</h2>
            <p className="empty__text">新題目在台灣時間午夜 12 點上架。</p>
          </div>
        ) : (
          <>
            <figure className="home__map">
              <TrailMap tiers={status.kind === "new" ? [] : status.tiers} />
              <figcaption className="visually-hidden">{mapLabel(status)}</figcaption>
            </figure>
            <StatusLine status={status} count={slots.length} />
            <Cta status={status} />
            {status.kind === "done" && (
              <p className="home__next">
                下一張地圖 {nowSec === null ? "--:--:--" : hms(secondsToTaipeiMidnight(now))}{" "}
                後開放（台灣時間午夜）
              </p>
            )}
          </>
        )}

        <div className="home__links">
          <button
            type="button"
            aria-expanded={howOpen}
            aria-controls="how"
            onClick={() => setHowOpen((o) => !o)}
            className="link-btn"
          >
            怎麼玩
          </button>
        </div>

        <section id="how" aria-label="怎麼玩" className={howOpen ? "how is-open" : "how"}>
          <ol className="how__rules">
            {RULES.map((r, i) => (
              <li key={i}>
                <span className="how__num">{i + 1}</span>
                {r}
              </li>
            ))}
          </ol>
        </section>
      </main>

      <footer className="home-foot">
        <span className="home-foot__note">新題目在台灣時間午夜 12 點上架</span>
        <span className="home-foot__credit">
          Inspired by Krillion · 非商業學習專案
          <Link href="/privacy" className="home-foot__link">
            隱私
          </Link>
        </span>
      </footer>
    </div>
  );
}

/**
 * The line above the button: what today holds, where the timer is, or how the day went.
 * @param status - The player's day.
 * @param count - How many questions today has.
 */
function StatusLine({ status, count }: { status: DayStatus; count: number }) {
  if (status.kind === "new") {
    return (
      <p className="home__status">
        {count} 題 · 每題 {QUESTION_SECONDS} 秒
      </p>
    );
  }
  if (status.kind === "playing") {
    const q = status.current + 1;
    if (status.secondsLeft === null) {
      return (
        <p className="home__status">
          第 {q} / {status.total} 題
        </p>
      );
    }
    if (status.secondsLeft === 0) {
      return (
        <p className="home__status">
          <strong>第 {q} 題時間到了。</strong>
          <span className="muted">繼續看下一題。</span>
        </p>
      );
    }
    return (
      <p className="home__status">
        <strong>
          第 {q} 題計時中，剩 {status.secondsLeft} 秒。
        </strong>
        <span className="muted">離開頁面不會暫停。</span>
      </p>
    );
  }
  return (
    <p className="home__status">
      今天走了 <strong>{status.points}</strong> 分 · 最遠到了
      <strong className="accent">{status.furthest < 0 ? "起點" : TIER_INFO[status.furthest].env}</strong>
    </p>
  );
}

/**
 * The one button. Its label says exactly what happens next; all three states go to /play,
 * which shows the results when the day is finished.
 * @param status - The player's day.
 */
function Cta({ status }: { status: DayStatus }) {
  const label =
    status.kind === "new" ? "開始探索" : status.kind === "playing" ? "繼續探索" : "看今天的路線";
  return (
    <Link href="/play" className="home__cta">
      <span className="home__cta-text">
        {label}
        {status.kind === "playing" && (
          <span className="home__cta-sub">
            第 {status.current + 1} / {status.total} 題 · 目前 {status.points} 分
          </span>
        )}
      </span>
      <svg aria-hidden viewBox="0 0 20 20" className="home__cta-arrow">
        <path d="M3 10h13M11 5l5 5-5 5" />
      </svg>
    </Link>
  );
}

/**
 * One sentence for screen readers, since the map itself is a picture.
 * @param status - The player's day.
 */
function mapLabel(status: DayStatus): string {
  if (status.kind === "new") return "今天的地圖，還沒出發";
  const far = Math.max(-1, ...status.tiers);
  const where = far < 0 ? "起點" : TIER_INFO[far].env;
  return status.kind === "done"
    ? `今天的路線，最遠到了${where}`
    : `今天的地圖，走到第 ${status.current} 站，最遠到了${where}`;
}
