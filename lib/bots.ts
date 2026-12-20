const BOT_COUNT = 50;
const MU_RATIO = 0.2; // average bot = 20% of the max score
const SIGMA_RATIO = 0.15; // spread = 10% of the max score

/**
 * Turns a date into the PRNG seed, so each day gets its own fixed set of bots.
 * @example dateSeed("2026-12-20") // 20261220
 * @param date - The Taipei date (YYYY-MM-DD).
 * @returns The date's digits as one number.
 */
function dateSeed(date: string): number {
  return Number(date.replaceAll("-", ""));
}

/**
 * Seeded pseudo-random number generator (mulberry32, a standard public-domain PRNG).
 * Returns a function; each call gives the next number of a sequence fixed by the seed.
 * @example const rand = mulberry32(20261220); rand(); rand(); // same two numbers on every run
 * @param seed - Any integer; the same seed always gives the same sequence.
 * @returns A function that returns the next number in [0, 1).
 */
function mulberry32(seed: number): () => number {
  return function () {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Draws one number from a normal distribution (Box-Muller).
 * @param rand - A uniform [0, 1) generator, called twice.
 * @param mu - The mean.
 * @param sigma - The standard deviation.
 * @returns One sample, on average mu.
 */
function normalSample(rand: () => number, mu: number, sigma: number): number {
  const u1 = 1 - rand(); // (0, 1], so Math.log never gets 0
  const u2 = rand();
  const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2); // standard normal: mean 0, sd 1
  return mu + sigma * z;
}

/**
 * The day's baseline players: BOT_COUNT whole-number totals from a normal distribution,
 * clamped to [0, smax]. The same date always gives the same totals, so reseeding is safe.
 * @example makeBots("2026-12-20", 30) // [6, 4, 9, ...] (50 numbers)
 * @param date - The Taipei date (YYYY-MM-DD), used as the seed.
 * @param smax - The highest possible total that day (10 x questions).
 * @returns The bot totals.
 */
export function makeBots(date: string, smax: number): number[] {
  const rand = mulberry32(dateSeed(date)); // one generator for all bots
  const mu = MU_RATIO * smax;
  const sigma = SIGMA_RATIO * smax;
  const scores: number[] = [];
  for (let i = 0; i < BOT_COUNT; i++) {
    const s = Math.round(normalSample(rand, mu, sigma));
    scores.push(Math.min(smax, Math.max(0, s)));
  }
  return scores;
}
