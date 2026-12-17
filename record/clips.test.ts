import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { QUESTIONS } from '../score/questions.ts';
import { CLIPS, speedFor } from './clips.ts';

describe('speedFor keeps clips to about 30 seconds', () => {
  const cases: [seconds: number, speed: number][] = [
    [12, 1],
    [30, 1],
    [45, 1.5],
    [61, 2.1],
    [66, 2.2],
  ];
  for (const [seconds, speed] of cases) {
    test(`${seconds} seconds plays at ${speed}x`, () => assert.equal(speedFor(seconds), speed));
  }
});

describe('the clips', () => {
  const questions = (name: string) => CLIPS.find((clip) => clip.name === name)!.questions;

  test('there are three: the same question four ways, who to meet, and a private schedule three ways', () => {
    assert.deepEqual(CLIPS.map((clip) => clip.name), ['same-question', 'who-to-meet', 'private-schedule']);
    assert.equal(questions('same-question').length, 4);
    assert.equal(questions('private-schedule').length, 3);
  });

  test('each rewording starts a new chat, so no answer can be copied from the one before', () => {
    assert.deepEqual(CLIPS.map((clip) => clip.newChatEachTime ?? false), [true, false, false]);
  });

  test('never use a held-back wording, which would spoil the score', () => {
    const heldBack = QUESTIONS.flatMap((q) => q.wordings).filter((w) => w.set === 'held-back');
    const texts = new Set(heldBack.map((w) => w.text));
    for (const question of CLIPS.flatMap((clip) => clip.questions)) assert.ok(!texts.has(question), question);
  });
});
