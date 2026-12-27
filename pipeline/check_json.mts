/**
 * Read-only check of question JSON files with the game's real matcher.
 * Reports anything that would make scripts/import-json.mts fail or skip a file,
 * priors that are off the Zipf curve, and pinyin homophones between answers.
 *
 * Usage, from the project root:
 *   npx --no-install tsx pipeline/check_json.mts pipeline/staging
 */
import { readdirSync, readFileSync } from "node:fs";
import { normalize } from "../lib/normalize";
import { toPinyin } from "../lib/pinyin";

type QuestionFile = {
  question: string;
  answers: { id: string; canonical: string; aliases: string[]; prior: number }[];
};

const dir = process.argv[2] ?? "pipeline/staging";
const liveDir = "data/questions";

/**
 * Reads every .json file in a folder.
 * @param folder - The folder to read.
 * @returns File name and parsed content, sorted by name.
 */
function readFolder(folder: string): { file: string; data: QuestionFile }[] {
  return readdirSync(folder)
    .filter((f) => f.endsWith(".json"))
    .sort()
    .map((file) => ({ file, data: JSON.parse(readFileSync(`${folder}/${file}`, "utf8")) as QuestionFile }));
}

/**
 * Checks one question file.
 * @param data - The parsed question file.
 * @param liveQuestions - Question text to file name, for files already in data/questions.
 * @returns Problems found, and homophone pairs (informational).
 */
function checkFile(data: QuestionFile, liveQuestions: Map<string, string>): { problems: string[]; homophones: string[] } {
  const problems: string[] = [];
  const live = liveQuestions.get(data.question);
  if (live) problems.push(`question text already used by data/questions/${live} (the import would skip this file)`);

  const n = data.answers.length;
  if (n < 26) problems.push(`only ${n} answers (minimum 26)`);
  let harmonic = 0;
  for (let r = 1; r <= n; r++) harmonic += 1 / r;
  let offCurve = 0;
  data.answers.forEach((a, i) => {
    if (Math.abs(a.prior - 0.95 / (i + 1) / harmonic) > 2e-6) offCurve++;
    if (a.id !== String(i + 1).padStart(2, "0")) problems.push(`id ${a.id} at position ${i + 1}`);
  });
  // a note, not a failure: review merges and added answers move priors on purpose
  if (offCurve) console.log(`  note: ${offCurve} priors off the Zipf curve (expected after review edits)`);
  const sum = data.answers.reduce((s, a) => s + a.prior, 0);
  if (sum > 1 + 1e-9) problems.push(`prior sum ${sum} is over 1`);

  // same normalized form on two answers breaks the aliases unique constraint
  const owner = new Map<string, string>();
  const canonicals = new Set<string>();
  for (const a of data.answers) {
    if (canonicals.has(a.canonical)) problems.push(`IMPORT FAIL: duplicate canonical ${a.canonical}`);
    canonicals.add(a.canonical);
    for (const text of [a.canonical, ...a.aliases]) {
      const key = normalize(text);
      if (!key) problems.push(`empty after normalizing: ${JSON.stringify(text)}`);
      const other = owner.get(key);
      if (other && other !== a.canonical) problems.push(`IMPORT FAIL: ${text} (${key}) is on ${other} and ${a.canonical}`);
      if (!other) owner.set(key, a.canonical);
    }
  }

  // only aliases with Han characters get a pinyin entry; the higher prior wins a shared one
  const byPinyin = new Map<string, string>();
  const homophones: string[] = [];
  for (const a of data.answers) {
    for (const text of [a.canonical, ...a.aliases]) {
      const key = normalize(text);
      if (!/\p{Script=Han}/u.test(key)) continue;
      const py = toPinyin(key);
      const other = byPinyin.get(py);
      if (!other) byPinyin.set(py, a.canonical);
      else if (other !== a.canonical) homophones.push(`${py}: ${other} / ${a.canonical} (${text})`);
    }
  }
  return { problems, homophones };
}

const liveQuestions = new Map<string, string>();
if (dir !== liveDir) {
  for (const { file, data } of readFolder(liveDir)) liveQuestions.set(data.question, file);
}

let failed = 0;
for (const { file, data } of readFolder(dir)) {
  const sum = data.answers.reduce((s, a) => s + a.prior, 0);
  console.log(`\n${file}: ${data.answers.length} answers, prior sum ${sum.toFixed(4)}`);
  const { problems, homophones } = checkFile(data, liveQuestions);
  console.log(problems.length ? problems.join("\n") : "OK");
  if (homophones.length) console.log(`homophones (${homophones.length}): ${homophones.join("; ")}`);
  if (problems.length) failed++;
}
console.log(`\n${failed} file(s) with problems`);
process.exitCode = failed ? 1 : 0;
