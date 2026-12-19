const DAY_MS = 24 * 60 * 60 * 1000;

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
