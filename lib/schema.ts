import {
  pgTable,
  pgEnum,
  integer,
  text,
  date,
  smallint,
  doublePrecision,
  boolean,
  unique,
  foreignKey,
  check,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
export const verdict = pgEnum("verdict", [
  "pending",
  "llm_valid",
  "llm_invalid",
  "approved",
  "rejected",
]);
import { SLOTS } from "./keys";
/*
 * SCHEMA DESIGN (agreed 2026-12-15) -- translate each block into Drizzle below.
 *
 *
 *
 * questions
 *   id           int PK, identity
 *   text         text NOT NULL
 *   date         date NULL           -- Taipei calendar day; NULL = written but not scheduled
 *   slot         smallint NULL       -- 1..3 for now (7 later)
 *   total        int NOT NULL DEFAULT 0   -- N, copied from Redis nightly
 *   UNIQUE (date, slot)              -- one question per slot per day; NULLs don't collide
 *   CHECK ((date IS NULL) = (slot IS NULL))   -- both set or both null
 *   CHECK (slot BETWEEN 1 AND 3)
 */
export const questions = pgTable(
  "questions",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    text: text("text").notNull(),
    date: date("date"),
    slot: smallint("slot"),
    lastPlayed: date("last_played"),   // NULL = never played
    total: integer("total").notNull().default(0),
  },
  (t) => [
    unique().on(t.date, t.slot),
    check("date_slot_together", sql`(${t.date} IS NULL) = (${t.slot} IS NULL)`),
    check("slot_range", sql`${t.slot} BETWEEN 1 AND ${sql.raw(String(SLOTS))}`),
  ],
);
/** answers
 *   id           int PK, identity
 *   question_id  int NOT NULL -> questions.id
 *   canonical    text NOT NULL
 *   prior        double precision NOT NULL   -- p-hat, sum per question <= 1
 *   count        int NOT NULL DEFAULT 0      -- c_a, copied from Redis nightly
 *   approved     boolean NOT NULL DEFAULT false
 *   UNIQUE (id, question_id)         -- target for the composite FK in aliases
 */
export const answers = pgTable(
  "answers",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    qid: integer("question_id")
      .notNull()
      .references(() => questions.id, { onDelete: "cascade" }),
    canonical: text("canonical").notNull(),
    prior: doublePrecision("prior").notNull(),
    count: integer("count").notNull().default(0),
    approved: boolean("approved").notNull().default(false),
    joke: boolean("joke").notNull().default(false),
  },
  (t) => [unique().on(t.id, t.qid), unique().on(t.qid, t.canonical)],
);

/** aliases
 *   id           int PK, identity
 *   answer_id    int NOT NULL
 *   question_id  int NOT NULL        -- controlled denormalization (see FK below)
 *   alias        text NOT NULL       -- as written by you
 *   normalized   text NOT NULL       -- normalize(alias)
 *   pinyin       text NULL           -- toneless pinyin, for the homophone match
 *   FOREIGN KEY (answer_id, question_id) -> answers(id, question_id)
 *                                    -- forces alias.question_id to match its answer's
 *   UNIQUE (question_id, normalized) -- no alias collisions within one question
 */
export const aliases = pgTable(
  "aliases",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    aid: integer("answer_id").notNull(),
    qid: integer("question_id").notNull(),
    alias: text("alias").notNull(),
    normalized: text("normalized").notNull(),
    pinyin: text("pinyin"),
  },
  (t) => [
    unique().on(t.qid, t.normalized),
    foreignKey({
      columns: [t.aid, t.qid],
      foreignColumns: [answers.id, answers.qid],
    }).onDelete("cascade"),
  ],
);

/** misses
 *   id                   int PK, identity
 *   question_id          int NOT NULL -> questions.id
 *   guess                text NOT NULL   -- NORMALIZED guess
 *   count                int NOT NULL DEFAULT 1
 *   verdict              verdict NOT NULL DEFAULT 'pending'
 *   suggested_answer_id  int NULL -> answers.id   -- LLM's guess of which answer it belongs to
 *   UNIQUE (question_id, guess)      -- one row per distinct wrong guess per question (upsert target)
 *
 * ON DELETE: answers/aliases/misses cascade from their parent; suggested_answer_id -> set null.
 */

export const misses = pgTable(
  "misses",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    qid: integer("question_id")
      .notNull()
      .references(() => questions.id, { onDelete: "cascade" }),
    guess: text("guess").notNull(),
    count: integer("count").notNull().default(1),
    verdict: verdict("verdict").notNull().default("pending"),
    suggestedAnswerId: integer("suggested_answer_id").references(
      () => answers.id,
      {
        onDelete: "set null",
      },
    ),
  },
  (t) => [unique().on(t.qid, t.guess)],
);

/** daily_stats
 *   date       date PK            -- Taipei day
 *   finishers  int NOT NULL       -- people who finished all questions that day
 *   returned   int NOT NULL       -- of those, people who also finished the day before
 * Counts only: no player ids. Written once a day by the cron for yesterday (lib/stats.ts).
 */
export const dailyStats = pgTable("daily_stats", {
  date: date("date").primaryKey(),
  finishers: integer("finishers").notNull(),
  returned: integer("returned").notNull(),
});
