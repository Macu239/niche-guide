const TIERS = [
  //max score decide later
  { max: 0.002, name: "超小眾", points: 10 },
  { max: 0.01, name: "小眾", points: 7 },
  { max: 0.05, name: "少見", points: 4 },
  { max: 0.2, name: "常見", points: 2 },
  { max: Infinity, name: "大眾", points: 1 },
] as const;

const MAX_POINTS = TIERS[0].points; // 10, the 超小眾 tier

function rarity(c: number, n: number, prior: number, k = 50) {
  const p = (c + prior * k) / (n + k);
  return p;
}

function getTierFor(p: number) {
  return TIERS.find((t) => p < t.max) || TIERS[TIERS.length - 1];
}

export { rarity, getTierFor, MAX_POINTS };
