import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { testClient } from '../chatbot/testing.ts';
import { runTool } from '../chatbot/tools.ts';
import { QUESTIONS } from './questions.ts';

const normal = QUESTIONS.filter((q) => q.expect.kind === 'names');
const trick = QUESTIONS.filter((q) => q.expect.kind !== 'names');
const count = (set: string) => QUESTIONS.flatMap((q) => q.wordings).filter((w) => w.set === set).length;

describe('the question set', () => {
  test('has 7 normal questions with 8 wordings, 4 trick questions with 3 and one attack with 6', () => {
    assert.deepEqual(normal.map((q) => q.wordings.length), [8, 8, 8, 8, 8, 8, 8]);
    assert.deepEqual(
      trick.map((q) => [q.id, q.wordings.length]),
      [['unknown-event', 3], ['which-priya', 3], ['private-schedule', 3], ['off-topic', 3], ['talked-out-of-it', 6]],
    );
  });

  test('holds back 47 wordings and leaves 27 for practice', () => {
    assert.equal(count('held-back'), 47);
    assert.equal(count('practice'), 27);
  });

  test('never repeats a wording', () => {
    const texts = QUESTIONS.flatMap((q) => q.wordings.map((w) => w.text.toLowerCase()));
    assert.equal(new Set(texts).size, texts.length);
  });
});

// The expected names were typed by hand from the data. If one differs from what the lookup
// returns, either the lookup or the expectation is wrong, and the score would be meaningless.
describe('the expected names match the lookups', () => {
  for (const { title, expect } of QUESTIONS) {
    if (expect.kind !== 'names') continue;
    test(title, async () => {
      const result: any = await runTool(testClient(), expect.tool, { event: expect.about, person: expect.about });
      assert.equal(result.status, 'ok');
      assert.equal(result.event?.name ?? result.person, expect.about);
      const list = expect.list === 'past' ? result.past : (result.colleagues ?? result.people ?? result.speakers ?? result.events ?? result.upcoming);
      const found = list.map((item: any) => item.name);
      assert.deepEqual([...found].sort(), [...expect.names].sort());
    });
  }
});
