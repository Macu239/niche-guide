import { normalize } from "../lib/normalize";
import { redis } from "../lib/redis";
import { qkeys } from "../lib/keys";
import { toPinyin } from "./pinyin";

type Match = {
  id: string;
  via: "canonical" | "alias" | "pinyin";
  canonical: string;
};

/**
 * Checks a player's guess against one question's answer bank.
 * Exact alias match first; a toneless-pinyin (homophone) match only on a miss.
 * @example checkGuess("小英", "2026-12-18", 1) // { id: "07", via: "alias", canonical: "蔡英文" }
 * @param input - The raw guess as typed by the player.
 * @param date - The Taipei date (YYYY-MM-DD); the caller computes it once per request.
 * @param slot - Which of the day's questions (1..SLOTS).
 * @returns The match and how it was found, or undefined if the guess is not valid.
 */
async function checkGuess(
  input: string,
  date: string,
  slot: number,
): Promise<Match | undefined> {
  const k = qkeys(date, slot);
  const normalized = normalize(input);
  let via: Match["via"] | undefined;

  // exact alias first; pinyin only when there is no exact match
  let id = await redis.hget<string>(k.aliases, normalized);
  if (id === null) {
    if(!/\p{Script=Han}/u.test(input)){
      return undefined;
    }
    const py = toPinyin(normalized);
    id = await redis.hget<string>(k.pinyin, py);
    if (id === null) return undefined;
    via = "pinyin";
  }

  // id with no canonical name: stale or half-seeded Redis data
  const canonical = await redis.hget<string>(k.canonical, id);
  if (canonical === null) return undefined;

  return {
    id: String(id),
    via: via ?? (normalize(canonical) === normalized ? "canonical" : "alias"),
    canonical,
  };
}

//testing line
//console.log(checkGuess("老蔣"), checkGuess("阿 扁！"), checkGuess("台中"));
export { checkGuess };
