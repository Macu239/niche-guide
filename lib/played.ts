import type { Accepted } from "@/app/api/guess/route";
import { dkeys, qkeys, SLOTS } from "./keys";
import { redis } from "./redis";
import { TIER_INFO } from "@/lib/tiers";

export async function getPlayed(
  date: string,
  pid: string,
): Promise<Record<number, Accepted>> {
  const day = dkeys(date);

  const [points, ids] = await Promise.all([
    redis.hgetall<Record<string, number>>(day.player(pid)), // { "1": 7, "3": 2 } or null
    redis.hgetall<Record<string, string>>(day.answers(pid)), // { "1": "6048", "3": "718" } or null
  ]);
  if (!points) return {};
  const result: Record<number, Accepted> = {};

  for (let slot = 1; slot <= SLOTS; slot++) {
    const pts = points[String(slot)]; // 7, or undefined if not answered
    const raw = ids?.[slot];
    const id = raw === undefined ? undefined : String(raw);
    if (pts === undefined) continue;
    const canonical = id
      ? await redis.hget<string>(qkeys(date, slot).canonical, id)
      : null;
    result[slot] = {
      status: "accepted",
      id: id ?? "",
      canonical: canonical ?? "已作答",
      tier: TIER_INFO.find((t) => t.points === pts)?.name ?? "大眾",
      points: pts,
    };
  }

  return result;
}
