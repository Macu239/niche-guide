const TIERS = [
  //max score decide later
  { max: 0.002, name: "超小眾", points: 10 },
  { max: 0.01, name: "小眾", points: 7 },
  { max: 0.05, name: "少見", points: 4 },
  { max: 0.2, name: "常見", points: 2 },
  { max: Infinity, name: "大眾", points: 1 },
] as const;

const MAX_POINTS = TIERS[0].points; // 10, the 超小眾 tier

/**
 * Estimates how common an answer is: the share of players who give it, blended with its prior.
 * k is how many "imaginary players" the prior counts as. Real picks only outweigh the prior once
 * there are more than about k of them, so with a small k (50) a second player giving a rare answer
 * already dropped it from 超小眾 to 少見. k = 200 keeps early-day scores steady.
 * @example rarity(0, 10, 0.0001) // ~0.0001 -> 超小眾
 * @param c - Earlier picks of this answer today, not counting this one.
 * @param n - Earlier accepted answers to this question today, not counting this one.
 * @param prior - The answer's expected share (0..1) from the question file.
 * @param k - Weight of the prior, in players.
 * @returns The estimated share of players giving this answer (0..1).
 */
function rarity(c: number, n: number, prior: number, k = 200) {
  const p = (c + prior * k) / (n + k);
  return p;
}

/**
 * Finds the tier for an estimated share: the first whose cut-off the share is under.
 * @param p - The share from rarity().
 * @returns The tier, with its name and points.
 */
function getTierFor(p: number) {
  return TIERS.find((t) => p < t.max) || TIERS[TIERS.length - 1];
}

export { rarity, getTierFor, MAX_POINTS };
