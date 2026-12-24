import type { Accepted } from "@/app/api/guess/route";
import { tierIndex } from "./tiers";

/** One of today's questions, as the page passes it to the game. */
export type DayQuestion = { slot: number; text: string };

/**
 * What happened on one question.
 * - Accepted: the answer that counted.
 * - TimedOut: time ran out; `last` is what was in the box ("" if empty).
 * - null: time ran out, saved before v2 (no input kept).
 */
export type TimedOut = { status: "timeout"; last: string };
export type Outcome = Accepted | TimedOut | null;

/** localStorage["game:{date}"]. v1 had no `v` and no `questions`. */
export type SavedDay = {
  v?: 2;
  current: number;
  deadline: number;
  questions?: DayQuestion[];
  results: Outcome[];
};

const KEY = (date: string) => `game:${date}`;

/**
 * Reads one day's saved progress. Browser only.
 * @param date - The Taipei date (YYYY-MM-DD).
 * @returns The saved day, or null if missing or unreadable.
 */
export function loadDay(date: string): SavedDay | null {
  const raw = localStorage.getItem(KEY(date));
  if (raw === null) return null;
  try {
    return JSON.parse(raw) as SavedDay;
  } catch {
    return null;
  }
}

/**
 * Writes one day's progress as v2.
 * @param date - The Taipei date (YYYY-MM-DD).
 * @param day - The progress to save.
 */
export function saveDay(date: string, day: SavedDay): void {
  localStorage.setItem(KEY(date), JSON.stringify({ ...day, v: 2 }));
}

/**
 * The tier an outcome reached.
 * @param o - One question's outcome.
 * @returns 0..4, or -1 when time ran out.
 */
export function outcomeTier(o: Outcome | undefined): number {
  return o && o.status === "accepted" ? tierIndex(o.tier) : -1;
}

/**
 * The single source every results view derives from: the tier list, the total and the furthest tier.
 * @param results - The day's outcomes in question order.
 */
export function summarize(results: Outcome[]) {
  const tiers = results.map(outcomeTier);
  const total = results.reduce(
    (s, o) => s + (o && o.status === "accepted" ? o.points : 0),
    0,
  );
  const furthest = Math.max(-1, ...tiers);
  return { tiers, total, furthest, found: tiers.filter((t) => t >= 0).length };
}

export function mergeResults(
  slots: number[],
  local: Outcome[],
  played: Record<number, Accepted>,
): Outcome[] {
  const out: Outcome[] = [];

  for (let i = 0; i < slots.length; i++) {
    const server = played[slots[i]];
    const client = local[i];
    if (server === undefined && client === undefined) break;

    out.push(server ?? client); //always pick server side record first
  }

  return out;
}

export type DayStatus =
  | { kind: "new" }
  | {
      kind: "playing";
      current: number;
      total: number;
      points: number;
      tiers: number[];
      secondsLeft: number | null;
    }
  | { kind: "done"; points: number; furthest: number; tiers: number[] };

export function dayStatus(
  saved: SavedDay | null,
  played: Record<number, Accepted>,
  slots: number[],
  now: number,
): DayStatus {
  // merge: server first, then local (you already have the function)
  const mergedResult = mergeResults(slots, saved?.results ?? [], played);
  // summarize the merged results -> tiers, total, furthest
  const summary = summarize(mergedResult ?? []);

  if (saved === null && Object.keys(played).length === 0)
    return { kind: "new" };
  if (mergedResult.length >= slots.length)
    return {
      kind: "done",
      points: summary.total,
      furthest: summary.furthest,
      tiers: summary.tiers,
    };
  return {
    kind: "playing",
    current: mergedResult.length,
    total: slots.length, //how may question are there
    points: summary.total, //total points
    tiers: summary.tiers,
    secondsLeft: saved
      ? Math.max(0, Math.ceil((saved.deadline - now) / 1000))
      : null,
  };
}
