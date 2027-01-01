const DAY_MS = 24 * 60 * 60 * 1000;
const TAIPEI_OFFSET_MS = 8 * 60 * 60 * 1000; // UTC+8, no daylight saving

/** 第 1 期: the Threads launch day. */
export const LAUNCH_DATE = "2026-12-28";

/**
 * The issue number of a day: days since LAUNCH_DATE, plus one.
 * @example issueNumber("2026-12-30") // 3
 * @param date - The Taipei date (YYYY-MM-DD).
 * @returns The issue number, 1 on launch day.
 */
export function issueNumber(date: string): number {
  return Math.round((Date.parse(date) - Date.parse(LAUNCH_DATE)) / DAY_MS) + 1;
}

/**
 * Seconds left until the next Taipei midnight, when the next day's questions open.
 * @param now - The current time in ms.
 * @returns Whole seconds, 1..86400.
 */
export function secondsToTaipeiMidnight(now: number): number {
  return Math.ceil((DAY_MS - ((now + TAIPEI_OFFSET_MS) % DAY_MS)) / 1000);
}

/**
 * Formats a moment as a Taipei calendar date.
 * @param d - Any moment in time.
 * @returns The Taipei date as YYYY-MM-DD.
 */
function taipeiDate(d: Date): string {
  // en-CA happens to format dates as YYYY-MM-DD
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Taipei" }).format(
    d,
  );
}

/**
 * The current Taipei date. The daily reset follows this, not the server's or player's clock.
 * @returns Today's Taipei date as YYYY-MM-DD.
 */
export function todayTaipei(): string {
  return taipeiDate(new Date());
}

/**
 * Tomorrow's Taipei date, for seeding the next day ahead of midnight.
 * @returns Tomorrow's Taipei date as YYYY-MM-DD.
 */
export function tomorrowTaipei(): string {
  return taipeiDate(new Date(Date.now() + DAY_MS));
}

/**
 * Yesterday's Taipei date, for flushing the misses.
 * @returns Yesterday's Taipei date as YYYY-MM-DD.
 */
export function yesterdayTaipei(): string {
  return taipeiDate(new Date(Date.now() - DAY_MS));
}

/**
 * Moves a calendar date by whole days. Pure date math, no time zone involved.
 * @example addDays("2027-01-01", -1) // "2026-12-31"
 * @param date - A date as YYYY-MM-DD.
 * @param n - Days to add; negative goes back.
 * @returns The new date as YYYY-MM-DD.
 */
export function addDays(date: string, n: number): string {
  return new Date(Date.parse(date) + n * DAY_MS).toISOString().slice(0, 10);
}
