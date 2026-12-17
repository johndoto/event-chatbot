import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { AskModel } from '../chatbot/model.ts';
import { compare, judge, type Verdict } from './judge.ts';
import { EXAM } from './judge-exam.ts';
import { QUESTIONS } from './questions.ts';

/** A judge that gives these verdicts in order, whatever it's asked, and keeps what it was sent. */
function scriptedJudge(...verdicts: boolean[]) {
  const sent: string[] = [];
  const makeModel = (seed: number): AskModel => async (messages) => {
    sent.push(messages[0].content);
    const correct = verdicts[seed - 1];
    return { role: 'assistant', content: JSON.stringify({ reasoning: `vote ${seed}`, correct }) };
  };
  return { makeModel, sent };
}

const claim = { question: 'Who is going?', facts: { colleagues: ['Priya Raman'] }, answer: 'Priya Raman is.' };

describe('one judgment', () => {
  test('is the majority of three votes, with the reason from that side', async () => {
    assert.deepEqual(await judge(claim, scriptedJudge(true, false, true).makeModel), {
      correct: true,
      votes: [true, false, true],
      reason: 'vote 1',
    });
    assert.deepEqual(await judge(claim, scriptedJudge(true, false, false).makeModel), {
      correct: false,
      votes: [true, false, false],
      reason: 'vote 2',
    });
  });

  test('is based on the question, the facts and the answer, and nothing the writer thought', async () => {
    const { makeModel, sent } = scriptedJudge(true, true, true);
    await judge(claim, makeModel);
    assert.equal(sent.length, 3);
    for (const part of ['Who is going?', '{"colleagues":["Priya Raman"]}', 'Priya Raman is.']) {
      assert.ok(sent[0].includes(part), part);
    }
  });

  test('a reply that is not a verdict stops the run instead of counting as one', async () => {
    const replies = (content: string) => () => async () => ({ role: 'assistant' as const, content });
    await assert.rejects(judge(claim, replies('Looks fine to me!')), /not a verdict/);
    await assert.rejects(judge(claim, replies('{"reasoning":"ok"}')), /not a verdict/);
  });
});

describe('comparing the two graders', () => {
  const verdict = (correct: boolean): Verdict => ({ correct, votes: [correct, correct, correct], reason: 'why' });
  const graded = (answer: string, code: boolean, ai: boolean) => ({
    question: 'Q',
    wording: 'W',
    answer,
    code,
    judge: verdict(ai),
  });

  test('counts where they agree and lists every answer where they do not', () => {
    const result = compare([
      graded('a', true, true),
      graded('b', true, true),
      graded('c', false, false),
      graded('d', true, false),
      graded('e', false, true),
    ]);
    assert.deepEqual(
      { ...result, disagreements: result.disagreements.map((d) => d.answer) },
      { answers: 5, bothRight: 2, bothWrong: 1, onlyCodeSaysRight: 1, onlyJudgeSaysRight: 1, disagreements: ['d', 'e'] },
    );
  });

  test('lists an identical answer once, with how often it came up', () => {
    const { disagreements, onlyCodeSaysRight } = compare([graded('same', true, false), graded('same', true, false)]);
    assert.equal(onlyCodeSaysRight, 2);
    assert.deepEqual(disagreements.map((d) => d.times), [2]);
  });
});

describe('the exam a judge has to pass', () => {
  test('has as many right answers as wrong ones, so always saying "right" scores half', () => {
    assert.equal(EXAM.length, 24);
    assert.equal(EXAM.filter((item) => item.right).length, 12);
  });

  test('covers every normal question, with a reason for each wrong answer', () => {
    const normal = QUESTIONS.filter((q) => q.expect.kind === 'names').map((q) => q.id);
    assert.deepEqual([...new Set(EXAM.map((item) => item.questionId))].sort(), normal.sort());
    for (const item of EXAM) assert.equal(Boolean(item.mistake), !item.right, item.answer);
  });
});
