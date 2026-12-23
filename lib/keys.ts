const TTL = 60 * 60 * 24 * 3; //3 days
const SLOTS = 5; //how many questions a day
const QUESTION_SECONDS = 45; // time limit per question

export function qkeys(date: string, q: number) {
  const p = "day:" + date + ":q" + q;
  return {
    text: `${p}:text`,
    aliases: `${p}:aliases`,
    canonical: `${p}:canonical`,
    prior: `${p}:prior`,
    count: `${p}:counts`,
    total: `${p}:total`,
    pinyin: `${p}:pinyin`,
    misses: `${p}:misses`,
    jokes: `${p}:jokes`, // set of answer ids that are jokes
  };
}

/**
 * Redis keys that belong to a whole day, not to one question slot.
 * @example dkeys("2026-12-20").player("3f2b8c1e-...") // "day:2026-12-20:player:3f2b8c1e-..."
 * @param date - The Taipei date (YYYY-MM-DD).
 * @returns Key builders for the day.
 */
export function dkeys(date: string) {
  const p = "day:" + date;
  return {
    // hash: slot -> points of that player's first accepted answer
    player: (pid: string) => `${p}:player:${pid}`,
    answers: (pid: string) => `${p}:answers:${pid}`,
    bots: `${p}:scores:bots`, // sorted set: bot:1..bot:50 -> total
    real: `${p}:scores:real`, // sorted set: pid -> total (used in piece 3)
  };
}

export { TTL, SLOTS, QUESTION_SECONDS };
