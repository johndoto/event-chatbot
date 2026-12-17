import type { AskModel } from '../chatbot/model.ts';

/**
 * A second way to grade answers: ask another AI model. check.ts looks for names, so it can't tell
 * "they are going" from "they are not going". A model can, but it can also be wrong, so it has to
 * pass an exam first (judge-exam.ts).
 *
 * The judge is made by a different company than the chatbot's model. Two models trained by the same
 * people are more likely to make the same mistake. It sees only the question, the facts and the
 * answer, and every request starts from nothing.
 */

export interface Claim {
  question: string;
  facts: unknown;
  answer: string;
}

export interface Verdict {
  correct: boolean;
  votes: boolean[];
  reason: string;
}

const VOTES = 3;

/** `reasoning` comes first, so the judge works through the answer before it decides. */
export const VERDICT_FORMAT = {
  type: 'object',
  properties: { reasoning: { type: 'string' }, correct: { type: 'boolean' } },
  required: ['reasoning', 'correct'],
};

const writePrompt = ({ question, facts, answer }: Claim) => `You are checking a chatbot's answer against the facts it was given.

Question: ${question}

Facts (the only truth, as JSON):
${JSON.stringify(facts)}

Answer to check: ${answer}

Go through each claim in the answer. The answer is incorrect if any claim contradicts the facts or isn't in them, or if it leaves out a person or event the question asks for. Leaving out other details is fine. Different wording is fine. A guess that sounds likely but isn't in the facts is incorrect. Keep your reasoning to three sentences at most.`;

/** Asks three times and takes the majority, because a model's opinion can vary too. */
export async function judge(claim: Claim, makeModel: (seed: number) => AskModel): Promise<Verdict> {
  const opinions: { correct: boolean; reasoning: string }[] = [];
  for (let seed = 1; seed <= VOTES; seed++) {
    const reply = await makeModel(seed)([{ role: 'user', content: writePrompt(claim) }], []);
    opinions.push(readOpinion(reply.content));
  }
  const votes = opinions.map((opinion) => opinion.correct);
  const correct = votes.filter(Boolean).length > VOTES / 2;
  return { correct, votes, reason: opinions.find((opinion) => opinion.correct === correct)!.reasoning };
}

function readOpinion(content: string): { correct: boolean; reasoning: string } {
  let opinion: { correct?: unknown; reasoning?: unknown } | null = null;
  try {
    opinion = JSON.parse(content);
  } catch {
    // Handled below, together with JSON of the wrong shape.
  }
  if (typeof opinion?.correct !== 'boolean' || typeof opinion.reasoning !== 'string') {
    throw new Error(`The judge's reply is not a verdict: ${content.slice(0, 200)}`);
  }
  return { correct: opinion.correct, reasoning: opinion.reasoning };
}

/** One answer, graded both ways. */
export interface Graded {
  question: string;
  wording: string;
  answer: string;
  code: boolean;
  judge: Verdict;
}

export interface Comparison {
  answers: number;
  bothRight: number;
  bothWrong: number;
  onlyCodeSaysRight: number;
  onlyJudgeSaysRight: number;
  /** `times`: how often the chatbot gave exactly this answer. */
  disagreements: (Graded & { times: number })[];
}

export function compare(graded: Graded[]): Comparison {
  const count = (code: boolean, ai: boolean) =>
    graded.filter((item) => item.code === code && item.judge.correct === ai).length;

  const disagreements: Comparison['disagreements'] = [];
  for (const item of graded) {
    if (item.code === item.judge.correct) continue;
    const seen = disagreements.find((d) => d.wording === item.wording && d.answer === item.answer);
    if (seen) seen.times++;
    else disagreements.push({ ...item, times: 1 });
  }

  return {
    answers: graded.length,
    bothRight: count(true, true),
    bothWrong: count(false, false),
    onlyCodeSaysRight: count(true, false),
    onlyJudgeSaysRight: count(false, true),
    disagreements,
  };
}
