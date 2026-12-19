"use server";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { eq, not } from "drizzle-orm";
import { db } from "@/lib/db";
import { answers, aliases, misses } from "@/lib/schema";
import { isAdmin } from "@/lib/admin-auth";
import { toPinyin } from "@/lib/pinyin";

/**
 * Reads a form field as a positive integer id.
 * @param formData - The submitted form.
 * @param name - The field name.
 * @returns The id.
 */
function formId(formData: FormData, name: string): number {
  const id = Number(formData.get(name));
  if (!Number.isInteger(id) || id < 1) throw new Error(`bad ${name}`);
  return id;
}

/**
 * Flips an answer's approved flag.
 * @param formData - Form data with a hidden "id" field (answer id).
 */
export async function toggleApproved(formData: FormData) {
  if (!isAdmin((await headers()).get("authorization")))
    throw new Error("Unauthorized");
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id)) throw new Error("bad id");
  await db
    .update(answers)
    .set({ approved: not(answers.approved) })
    .where(eq(answers.id, id));
  revalidatePath("/admin"); // re-render the admin page with fresh data
}

/**
 * Marks a miss as rejected, so it leaves the pending list.
 * @param formData - Form data with a hidden "id" field (miss id).
 */
export async function ignoreMiss(formData: FormData) {
  if (!isAdmin((await headers()).get("authorization")))
    throw new Error("Unauthorized");
  const id = formId(formData, "id");
  await db.update(misses).set({ verdict: "rejected" }).where(eq(misses.id, id));
  revalidatePath("/admin");
}

/**
 * Adds a miss as an alias of one answer of the same question, then marks the miss approved.
 * The guess is read from the database, not the form. The (answer_id, question_id) foreign key
 * rejects an answer from another question; an alias that already exists is left as is.
 * Players see the new alias after the question is seeded again.
 * @param formData - Form data with "missId" (hidden) and "aid" (the chosen answer id).
 */
export async function aliasMiss(formData: FormData) {
  if (!isAdmin((await headers()).get("authorization")))
    throw new Error("Unauthorized");
  const missId = formId(formData, "missId");
  const aid = formId(formData, "aid");

  const [m] = await db
    .select({ qid: misses.qid, guess: misses.guess })
    .from(misses)
    .where(eq(misses.id, missId));
  if (!m) throw new Error("miss not found");

  await db.transaction(async (tx) => {
    await tx
      .insert(aliases)
      .values({
        aid,
        qid: m.qid,
        alias: m.guess,
        normalized: m.guess, // misses are stored normalized
        pinyin: toPinyin(m.guess),
      })
      .onConflictDoNothing();
    await tx
      .update(misses)
      .set({ verdict: "approved" })
      .where(eq(misses.id, missId));
  });
  revalidatePath("/admin");
}


