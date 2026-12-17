import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { rankPeople, type Background } from './rank.ts';

const me: Background = {
  name: 'Me',
  senior: false,
  company: { name: 'Mine', industry: 'logistics' },
  pastCompanies: [{ name: 'Old Place' }],
  skills: ['TypeScript', 'SQL', 'React', 'Go'],
  school: 'My School',
};

/** Someone with nothing in common with me, plus whatever the test gives them. */
const someone = (name: string, more: Partial<Background> = {}, speaking = false) => ({
  speaking,
  person: {
    name,
    senior: false,
    company: { name: 'Elsewhere', industry: 'games' },
    pastCompanies: [],
    skills: [],
    school: 'Another School',
    ...more,
  } satisfies Background,
});

const score = (candidate: ReturnType<typeof someone>) => rankPeople(me, [candidate])[0]?.score;

describe('points for what we share', () => {
  const school = { school: 'My School' }; // 2 points: enough to qualify on its own

  test('a past employer of mine is worth 3, whether they left or still work there', () => {
    assert.equal(score(someone('A', { pastCompanies: [{ name: 'Old Place' }] })), 3);
    assert.equal(score(someone('A', { company: { name: 'Old Place', industry: 'data' } })), 3);
  });

  test('the same school is worth 2', () => assert.equal(score(someone('A', school)), 2));

  test('each shared skill is worth 1, up to 3', () => {
    assert.equal(score(someone('A', { skills: ['SQL', 'React', 'Cooking'] })), 2);
    assert.equal(score(someone('A', { skills: ['TypeScript', 'SQL', 'React', 'Go'] })), 3);
  });

  test('the same industry is worth 1', () => {
    assert.equal(score(someone('A', { ...school, company: { name: 'Rival', industry: 'logistics' } })), 3);
  });

  test('being important adds 2 for speaking and 1 for a senior role', () => {
    assert.equal(score(someone('A', school, true)), 4);
    assert.equal(score(someone('A', { ...school, senior: true })), 3);
  });
});

describe('who makes the list', () => {
  test('being important is not enough without a shared background', () => {
    assert.deepEqual(rankPeople(me, [someone('Famous', { senior: true, skills: ['SQL'] }, true)]), []);
  });

  test('the best three, with ties in name order', () => {
    const two = { school: 'My School' };
    const ranked = rankPeople(me, [
      someone('Dora', two),
      someone('Cleo', two),
      someone('Best', { ...two, skills: ['SQL'] }),
      someone('Abel', two),
    ]);
    assert.deepEqual(ranked.map((r) => r.candidate.person.name), ['Best', 'Abel', 'Cleo']);
  });

  test('every point comes with a reason in plain words', () => {
    const [everything] = rankPeople(me, [
      someone(
        'A',
        {
          senior: true,
          school: 'My School',
          skills: ['SQL', 'React', 'Go'],
          company: { name: 'Rival', industry: 'logistics' },
          pastCompanies: [{ name: 'Old Place' }],
        },
        true,
      ),
    ]);
    assert.deepEqual(everything.reasons, [
      'used to work at Old Place, like you',
      'went to My School, like you',
      'shares your skills in SQL, React and Go',
      'also works in logistics',
      'is speaking at the event',
      'has a senior role',
    ]);
    const [stillThere] = rankPeople(me, [someone('B', { company: { name: 'Old Place', industry: 'data' } })]);
    assert.deepEqual(stillThere.reasons, ['works at Old Place, where you used to work']);
  });
});
