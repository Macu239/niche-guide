import { checkGuess } from "@/lib/lookup";
import { redis } from "@/lib/redis";
import { todayTaipei } from "@/lib/date";
import { qkeys, dkeys, TTL, SLOTS } from "@/lib/keys";
import { rarity, getTierFor } from "@/lib/score";
import { guessLimit } from "@/lib/ratelimit";
import { normalize } from "@/lib/normalize";
import { getPlayerId } from "@/lib/player";
import { TIER_INFO } from "@/lib/tiers";

export type GuessResponse =
  | { status: "wrong" }
  | { status: "confirm"; canonical: string }
  | {
      status: "accepted";
      id: string;
      canonical: string;
      tier: string;
      points: number;
    }
  | { status: "joke"; canonical: string };
export type Accepted = Extract<GuessResponse, { status: "accepted" }>;

/**
 * Checks a player's guess on the server.
 * Expects a JSON body like { "guess": "小英", "slot": 1 }.
 * @param request - The incoming POST request.
 * @returns 200 with { ok: true, details: GuessResponse }, 400 on bad input, or 429 when rate limited.
 */
export async function POST(request: Request) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0] ?? "local";
  const { success } = await guessLimit.limit(ip);
  let body: unknown;

  if (!success) {
    return Response.json({ error: "too many requests" }, { status: 429 });
  }

  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "invalid JSON" }, { status: 400 });
  }

  if (
    typeof body !== "object" ||
    body === null ||
    !("guess" in body) ||
    typeof body.guess !== "string" ||
    !("slot" in body) ||
    typeof body.slot !== "number" ||
    !Number.isInteger(body.slot) ||
    body.slot < 1 ||
    body.slot > SLOTS
  ) {
    return Response.json({ error: "bad request" }, { status: 400 });
  }

  const date = todayTaipei(); // once per request, so lookup and counts use the same day
  const k = qkeys(date, body.slot);
  //player replay validation:
  const pid = await getPlayerId();
  const playerKey = dkeys(date).player(pid);
  const answersKey = dkeys(date).answers(pid);
  const slot = String(body.slot);
  const checking = redis.multi();
  checking.hget(playerKey, slot);
  checking.hget(answersKey, slot);
  const [prev, prevId] = await checking.exec<[number | null, string | null]>();

  if (prev !== null) {
    const canonical = prevId
      ? await redis.hget<string>(k.canonical, prevId)
      : null;
    const info = TIER_INFO.find((t) => t.points === prev);
    const details: GuessResponse = {
      status: "accepted",
      id: prevId === null ? "" : String(prevId),
      canonical: canonical ?? "已作答",
      tier: info?.name ?? "大眾",
      points: prev,
    };
    return Response.json({
      ok: true,
      details,
    });
  }

  const match = await checkGuess(body.guess, date, body.slot);
  let details: GuessResponse;
  if (!match) {
    details = { status: "wrong" };
    const g = normalize(body.guess);
    if (g.length > 0 && g.length <= 30) {
      const tx = redis.multi();
      tx.hincrby(k.misses, g, 1);
      tx.expire(k.misses, TTL);
      await tx.exec();
    }
  } else {
    const canonical = match.canonical;
    if (match.via === "canonical") {
      if (await redis.sismember(k.jokes, match.id)) {
        details = { status: "joke", canonical };
      } else {
        const tx = redis.multi();
        tx.hincrby(k.count, match.id, 1);
        tx.incr(k.total);
        tx.hget(k.prior, match.id);
        tx.expire(k.count, TTL);
        tx.expire(k.total, TTL);
        const [c, n, prior] =
          await tx.exec<[number, number, number | null, number, number]>();
        if (prior === null) throw new Error(`prior not found for ${match.id}`);
        const p = rarity(c - 1, n - 1, Number(prior));
        const tier = getTierFor(p);

        // only the first accepted answer per slot counts toward this player's total

        const ptx = redis.multi();
        ptx.hsetnx(playerKey, slot, tier.points);
        ptx.hsetnx(answersKey, slot, match.id); //match.id = answer id
        ptx.expire(playerKey, TTL);
        ptx.expire(answersKey, TTL);
        await ptx.exec();

        details = {
          status: "accepted",
          id: match.id,
          canonical,
          tier: tier.name,
          points: tier.points,
        };
      }
    } else {
      details = { status: "confirm", canonical };
    }
  }

  return Response.json({ ok: true, details });
}
