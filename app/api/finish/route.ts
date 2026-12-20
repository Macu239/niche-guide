import { redis } from "@/lib/redis";
import { todayTaipei } from "@/lib/date";
import { dkeys, TTL } from "@/lib/keys";
import { guessLimit } from "@/lib/ratelimit";
import { getPlayerId } from "@/lib/player";

/**
 * Saves the player's day total once and returns how many players they beat.
 * The total is summed on the server from the player's accepted answers, never sent by the client.
 * While fewer than 50 real players have finished, the 50 baseline bots are included (option B).
 * @param request - The incoming POST request (no body needed).
 * @returns 200 with { total, beat (0..1), withBots }, or 429 when rate limited.
 */
export async function POST(request: Request) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0] ?? "local";
  const { success } = await guessLimit.limit(ip);
  if (!success) {
    return Response.json({ error: "too many requests" }, { status: 429 });
  }

  const pid = await getPlayerId();
  const date = todayTaipei();
  const day = dkeys(date);

  const h = await redis.hgetall<Record<string, number>>(day.player(pid));
  const sum = Object.values(h ?? {}).reduce((acc, v) => acc + Number(v), 0);

  // save once: NX keeps the first total, so calling finish again can't change it
  const save = redis.multi();
  save.zadd(day.real, { nx: true }, { score: sum, member: pid });
  save.expire(day.real, TTL);
  save.zscore(day.real, pid);
  const [, , stored] =
    await save.exec<[number | null, number, number | null]>();
  const mine = Number(stored ?? sum);

  // percentile: count everyone strictly below me ("(" = exclusive)
  const below = `(${mine}`;
  const stats = redis.multi();
  stats.zcard(day.real);
  stats.zcount(day.real, "-inf", below);
  stats.zcard(day.bots);
  stats.zcount(day.bots, "-inf", below);
  const [realCount, realBelow, botCount, botBelow] =
    await stats.exec<[number, number, number, number]>();

  const withBots = realCount < 50;
  const all = realCount + (withBots ? botCount : 0);
  const beaten = realBelow + (withBots ? botBelow : 0);
  const beat = all > 1 ? beaten / (all - 1) : 0;

  return Response.json({ total: mine, beat, withBots });
}
