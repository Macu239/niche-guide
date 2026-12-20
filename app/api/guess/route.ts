import { checkGuess } from "@/lib/lookup";
import { redis } from "@/lib/redis";
import { todayTaipei } from "@/lib/date";
import { qkeys, dkeys, TTL, SLOTS } from "@/lib/keys";
import { rarity, getTierFor } from "@/lib/score";
import { guessLimit } from "@/lib/ratelimit";
import { normalize } from "@/lib/normalize";
import { cookies } from "next/headers";

export type GuessResponse =
  | { status: "wrong" }
  | { status: "confirm"; canonical: string }
  | {
      status: "accepted";
      id: string;
      canonical: string;
      tier: string;
      points: number;
    };
export type Accepted = Extract<GuessResponse, { status: "accepted" }>;

// shape of crypto.randomUUID(); any other cookie value is replaced, since pid ends up in Redis keys
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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

  const store = await cookies();
  // anonymous player id, issued by the server so the client can't pick or read it
  let pid = store.get("pid")?.value;
  if (!pid || !UUID_RE.test(pid)) {
    pid = crypto.randomUUID();
    store.set("pid", pid, {
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 365, // one year
    });
  }

  const date = todayTaipei(); // once per request, so lookup and counts use the same day
  const match = await checkGuess(body.guess, date, body.slot);
  const k = qkeys(date, body.slot);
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
      const playerKey = dkeys(date).player(pid);
      const ptx = redis.multi();
      ptx.hsetnx(playerKey, String(body.slot), tier.points);
      ptx.expire(playerKey, TTL);
      await ptx.exec();

      details = {
        status: "accepted",
        id: match.id,
        canonical,
        tier: tier.name,
        points: tier.points,
      };
    } else {
      details = { status: "confirm", canonical };
    }
  }

  return Response.json({ ok: true, details });
}
