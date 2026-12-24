/** One reviewer decision for a single miss. */
export type Decision =
  | { type: "alias"; aid: number; note?: string }
  | { type: "new"; canonical: string; prior: number; note?: string }
  | { type: "joke"; note?: string }
  | { type: "reject"; note?: string };

/** A pending miss as written to misses.json. */
export type ReviewMiss = {
  id: number;
  guess: string;
  count: number;
  decision: Decision | null;
};

/** One question in misses.json: its answers plus its pending misses. */
export type Entry = {
  qid: number;
  question: string;
  answers: { id: number; canonical: string }[];
  misses: ReviewMiss[];
};