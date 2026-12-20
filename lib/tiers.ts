/**
 * Display data for the five rarity tiers, ordered from the most common (0) to the rarest (4).
 * Client-safe: no server imports. The scoring cut-offs themselves stay in lib/score.ts.
 */
export const TIER_INFO = [
  { name: "大眾", env: "柏油路", points: 1, share: "20% 以上" },
  { name: "常見", env: "步道", points: 2, share: "5% 到 20%" },
  { name: "少見", env: "森林", points: 4, share: "1% 到 5%" },
  { name: "小眾", env: "山區", points: 7, share: "0.2% 到 1%" },
  { name: "超小眾", env: "未開發", points: 10, share: "不到 0.2%" },
] as const;

export type TierIndex = 0 | 1 | 2 | 3 | 4;

/**
 * Turns a tier name from the API (e.g. "小眾") into its index.
 * @example tierIndex("小眾") // 3
 * @param name - The tier name as /api/guess returns it.
 * @returns 0..4, or -1 when the name is unknown.
 */
export function tierIndex(name: string): number {
  return TIER_INFO.findIndex((t) => t.name === name);
}
