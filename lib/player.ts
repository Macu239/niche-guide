import { cookies } from "next/headers";

// shape of crypto.randomUUID(); any other cookie value is replaced, since pid ends up in Redis keys
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Returns this player's anonymous id from the "pid" cookie, issuing a new httpOnly cookie
 * when it is missing or malformed. Only call it from a Route Handler or Server Function,
 * since setting a cookie is not allowed during rendering.
 * @returns A UUID that identifies the player across the day's requests.
 */
export async function getPlayerId(): Promise<string> {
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

  return pid;
}

export async function readPlayerId(): Promise<string | null> {
  const pid = (await cookies()).get("pid")?.value;
  if (pid && UUID_RE.test(pid)) {
    return pid;
  }
  return null;
}
