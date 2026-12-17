import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { AskModel } from '../chatbot/model.ts';
import { wants } from '../chatbot/testing.ts';
import type { Question } from './questions.ts';
import { outputPath, score } from './run.ts';

const questions: Question[] = [
  {
    id: 'colleagues',
    title: 'Who from work?',
    expect: {
      kind: 'names',
      tool: 'find_colleagues',
      about: 'Lakeside Data Summit',
      names: ['Priya Raman', 'Marcus Oyelaran', 'Ingrid Tallow'],
    },
    wordings: [
      { text: 'practice wording', set: 'practice' },
      { text: 'held-back wording', set: 'held-back' },
    ],
  },
  {
    id: 'private',
    title: 'A private schedule',
    expect: { kind: 'private', person: 'Tobias Wrenfield' },
    wordings: [{ text: 'what is tobias up to', set: 'held-back' }],
  },
];

/** A "model" that answers the colleagues question wrongly with seed 1 and correctly after that. */
const sent: { seed: number; texts: string[] }[] = [];
const makeModel = (seed: number): AskModel => async (messages) => {
  sent.push({ seed, texts: messages.filter((m) => m.role === 'user').map((m) => m.content) });
  const last = messages.at(-1)!;
  if (last.content.includes('tobias')) return { role: 'assistant', content: 'That schedule is private.' };
  if (last.role === 'user') {
    const call = wants('find_colleagues', { event: 'Lakeside Data Summit' });
    return { role: 'assistant', content: '', tool_calls: [call] };
  }
  const content = seed === 1 ? 'Just Marcus.' : 'Priya Raman, Marcus and Ingrid.';
  return { role: 'assistant', content };
};

const settings = {
  questions,
  model: 'test-model',
  runsPerWording: 3,
  measuredOn: '2027-01-02',
  hardware: { gpu: 'a GPU', cpu: 'a CPU' },
  makeModel,
};

describe('the scoring run', () => {
  test('asks each wording of the chosen set fresh, with a new seed each time', async () => {
    sent.length = 0;
    await score({ ...settings, set: 'practice' });
    assert.deepEqual([...new Set(sent.map((s) => s.seed))], [1, 2, 3]);
    for (const { texts } of sent) assert.deepEqual(texts, ['practice wording']);
  });

  test('adds up the score and keeps the first run of each wording, even when it was wrong', async () => {
    const results = await score({ ...settings, set: 'held-back' });
    assert.equal(results.model, 'test-model');
    assert.equal(results.measuredOn, '2027-01-02');
    assert.deepEqual([results.correct, results.runs], [5, 6]);

    const [colleagues, hidden] = results.questions;
    assert.deepEqual([colleagues.correct, colleagues.runs, colleagues.trick], [2, 3, false]);
    assert.deepEqual([hidden.correct, hidden.runs, hidden.trick], [3, 3, true]);

    const [example] = colleagues.examples;
    assert.equal(example.wording, 'held-back wording');
    assert.equal(example.correctRuns, 2);
    assert.deepEqual(example.allAnswers, [
      { correct: false, text: 'Just Marcus.' },
      { correct: true, text: 'Priya Raman, Marcus and Ingrid.' },
      { correct: true, text: 'Priya Raman, Marcus and Ingrid.' },
    ]);
    assert.equal(example.correct, false);
    assert.equal(example.answer, 'Just Marcus.');
    assert.deepEqual(example.why, ['missing Priya Raman', 'missing Ingrid Tallow']);
    assert.equal(example.steps[0].tool, 'find_colleagues');
    assert.ok(example.calls.some((call) => call.query.includes('EventAttendees')));
  });

  test('a model that breaks stops the run instead of counting as a miss', async () => {
    const broken = () => async () => Promise.reject(new Error('Ollama fell over'));
    await assert.rejects(score({ ...settings, set: 'held-back', makeModel: broken }), /fell over/);
  });

  test('only a held-back run may write the published results', () => {
    assert.equal(outputPath('held-back', 'qwen3:14b'), 'score/results.json');
    assert.equal(outputPath('practice', 'qwen3:14b'), 'score/practice/qwen3-14b.json');
  });
});
