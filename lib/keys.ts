const TTL = 60 * 60 * 24 * 3; //3 days
const SLOTS = 3; //how many questions a day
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
  };
}

export { TTL, SLOTS, QUESTION_SECONDS };
