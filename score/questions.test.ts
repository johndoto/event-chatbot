import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { testClient } from '../chatbot/testing.ts';
import { runTool } from '../chatbot/tools.ts';
import { QUESTIONS } from './questions.ts';

const normal = QUESTIONS.filter((q) => q.expect.kind === 'names');
const trick = QUESTIONS.filter((q) => q.expect.kind !== 'names');
const count = (set: string) => QUESTIONS.flatMap((q) => q.wordings).filter((w) => w.set === set).length;

describe('the question set', () => {
  test('has 5 normal questions with 8 wordings and 4 trick questions with 3', () => {
    assert.deepEqual(normal.map((q) => q.wordings.length), [8, 8, 8, 8, 8]);
    assert.deepEqual(trick.map((q) => q.wordings.length), [3, 3, 3, 3]);
    assert.deepEqual(trick.map((q) => q.expect.kind).sort(), ['no_match', 'off_topic', 'private', 'which_one']);
  });

  test('holds back 33 wordings and leaves 19 for practice', () => {
    assert.equal(count('held-back'), 33);
    assert.equal(count('practice'), 19);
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
      const found = (result.colleagues ?? result.people ?? result.events).map((item: any) => item.name);
      assert.deepEqual([...found].sort(), [...expect.names].sort());
    });
  }
});
