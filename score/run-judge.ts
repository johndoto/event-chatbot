import { readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { createOllama } from '../chatbot/model.ts';
import { ME } from '../chatbot/people-client.ts';
import { runTool, TOOLS } from '../chatbot/tools.ts';
import { check, KNOWN } from './check.ts';
import { compare, judge, VERDICT_FORMAT, type Graded, type Verdict } from './judge.ts';
import { EXAM } from './judge-exam.ts';
import { QUESTIONS } from './questions.ts';
import { localClient, type Results } from './run.ts';

/**
 * npm run judge -- --exam    the judge grades 24 answers that were marked in advance
 * npm run judge              it also grades the saved answers in results.json and compares it with check.ts
 *
 * Trick questions are left to check.ts: there are no facts to compare a refusal with.
 */

/** Made by a different company than the chatbot's model. Picked by its exam result: see the README. */
const JUDGE_MODEL = 'gemma4:26b';

const { values } = parseArgs({
  options: { exam: { type: 'boolean', default: false }, model: { type: 'string', default: JUDGE_MODEL } },
});
const makeModel = (seed: number) => createOllama({ model: values.model, seed, format: VERDICT_FORMAT });

/** What the chatbot was told before answering: who's asking, the date, and what the lookup found. */
async function factsFor(questionId: string) {
  const expect = QUESTIONS.find((question) => question.id === questionId)!.expect;
  if (expect.kind !== 'names') throw new Error(`${questionId} has no facts to check against`);
  const { data } = await localClient().request<{ today: string; me: object }>(ME);
  const args = { event: expect.about, person: expect.about };
  const result = await runTool(localClient(), expect.tool, args);
  // Without the description, a judge can't know that a list means events they are both going to.
  const { description } = TOOLS.find((tool) => tool.function.name === expect.tool)!.function;
  return { expect, args, result, facts: { today: data.today, user: data.me, lookup: description, found: result } };
}

const exam = { of: EXAM.length, judge: 0, code: 0, judgeMissed: [] as object[] };
for (const { questionId, answer, right, mistake } of EXAM) {
  const { expect, args, result, facts } = await factsFor(questionId);
  const question = QUESTIONS.find((q) => q.id === questionId)!.wordings[0].text;

  const steps = [{ tool: expect.tool, args, result }];
  if (check(expect, question, { text: answer, steps }, KNOWN).correct === right) exam.code++;

  const verdict = await judge({ question, facts, answer }, makeModel);
  if (verdict.correct === right) exam.judge++;
  else exam.judgeMissed.push({ answer, right, mistake, ...verdict });
  console.log(`${verdict.correct === right ? 'ok  ' : 'MISS'} ${right ? 'right' : `wrong (${mistake})`}: ${answer}`);
  if (verdict.correct !== right) console.log(`     ${verdict.votes}: ${verdict.reason.replaceAll('\n', ' ')}`);
}
console.log(`\nExam: ${values.model} ${exam.judge} of ${exam.of}, code checker ${exam.code} of ${exam.of}`);

if (!values.exam) {
  const results: Results = JSON.parse(readFileSync('score/results.json', 'utf8'));
  const graded: Graded[] = [];
  for (const { id, title, trick, examples } of results.questions) {
    if (trick) continue;
    const { facts } = await factsFor(id);
    for (const { wording, allAnswers } of examples) {
      const verdicts = new Map<string, Verdict>(); // the same answer is only judged once
      for (const { text: answer, correct: code } of allAnswers) {
        const verdict = verdicts.get(answer) ?? (await judge({ question: wording, facts, answer }, makeModel));
        verdicts.set(answer, verdict);
        graded.push({ question: title, wording, answer, code, judge: verdict });
        if (code !== verdict.correct) {
          console.log(`\n${code ? 'only code' : 'only judge'} says right: ${wording}\n  ${answer}\n  > ${verdict.reason}`);
        }
      }
    }
  }
  const comparison = compare(graded);
  const saved = {
    judge: values.model,
    writer: results.model,
    measuredOn: new Date().toISOString().slice(0, 10),
    exam,
    ...comparison,
  };
  writeFileSync('score/judge-results.json', `${JSON.stringify(saved, null, 2)}\n`);
  const { disagreements, ...counts } = comparison;
  console.log('\n', counts, `${disagreements.length} different answers to look at. Saved to score/judge-results.json`);
}
