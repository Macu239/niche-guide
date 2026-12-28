import { normalize } from "../lib/normalize";
import { db, client } from "../lib/db";
import { questions, answers, aliases } from "../lib/schema";
import { readdirSync, readFileSync } from "node:fs";
import { eq } from "drizzle-orm";
import { toPinyin } from "@/lib/pinyin";

/** The JSON answer bank pipeline/build_question.py writes. */
type QuestionFile = {
  question: string;
  answers: { canonical: string; prior: number; aliases: string[] }[];
};

const dir = "data/questions";
const files = readdirSync(dir)
  .filter((f) => f.endsWith(".json"))
  .sort();

for (const file of files) {
  const question_JSON = JSON.parse(
    readFileSync(`${dir}/${file}`, "utf8"),
  ) as QuestionFile;

  //checking priors, have to be < 1
  const EPS = 1e-9;
  const sum = question_JSON.answers.reduce((s, a) => s + a.prior, 0);
  if (sum > 1 + EPS) {
    console.warn(`File ${file} has answers with total prior > 1`);
    continue;
  }

  //chekcing wether the question already exist on the database
  const existing = await db
    .select({ id: questions.id })
    .from(questions)
    .where(eq(questions.text, question_JSON.question));
  if (existing.length > 0) {
    console.log(`skip ${file}`);
    continue;
  }

  try {
    await db.transaction(async (tx) => {
      // insert the question
      const [q] = await tx
        .insert(questions)
        .values({ text: question_JSON.question, date: null, slot: null })
        .returning({ id: questions.id });

      const a = await tx
        .insert(answers)
        .values(
          question_JSON.answers.map((ans) => ({
            qid: q.id,
            canonical: ans.canonical,
            prior: ans.prior,
          })),
        )
        .returning({ id: answers.id, canonical: answers.canonical });

      const idByCanonical = new Map(a.map((r) => [r.canonical, r.id]));

      const aliasObj: (typeof aliases.$inferInsert)[] = []; //optimizing for inserting

      for (const ans of question_JSON.answers) {
        const seen = new Set<string>();

        for (const alias of [ans.canonical, ...ans.aliases]) {
          const n = normalize(alias);
          if (seen.has(n)) continue;
          seen.add(n);

          aliasObj.push({
            aid: idByCanonical.get(ans.canonical)!,
            qid: q.id,
            alias: alias,
            normalized: n,
            pinyin: toPinyin(n),
          });
        }
      }

      await tx.insert(aliases).values(aliasObj);
    });
    console.log(`imported ${file}`);
  } catch (err) {
    console.error(`failed ${file}:`, err instanceof Error ? err.message : err);
  }
}

await client.end();
