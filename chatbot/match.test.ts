import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { events, people } from '../people-api/data.ts';
import { matchName } from './match.ts';

/** The result as plain text: the matched name, or the names to choose from, or "none". */
function find(typed: string, items: { name: string }[]) {
  const result = matchName(typed, items);
  if (result.status === 'match') return result.item.name;
  if (result.status === 'many') return result.items.map((i) => i.name);
  return 'none';
}

describe('finding an event by the name someone typed', () => {
  const cases: [typed: string, expected: string | string[]][] = [
    ['lakeside data summit', 'Lakeside Data Summit'],
    ['lakeside data', 'Lakeside Data Summit'],
    ['lakeside', ['Lakeside Data Summit', 'Lakeside Design Week']],
    ['lakside data sumit', 'Lakeside Data Summit'],
    ['the Lakeside Data Summit 2027', 'Lakeside Data Summit'],
    ['the Foxmantle conference', 'Foxmantle Frontend Conf'],
    ['Moonbase Expo', 'none'],
    ['', 'none'],
    ['the', 'none'],
    ['2027', 'none'],
  ];
  for (const [typed, expected] of cases) {
    test(`"${typed}"`, () => assert.deepEqual(find(typed, events), expected));
  }
});

describe('finding a person by the name someone typed', () => {
  const cases: [typed: string, expected: string | string[]][] = [
    ['priya', ['Priya Raman', 'Priya Castell']],
    ['priya raman', 'Priya Raman'],
    ['Priya Castell (Hollowell Analytics)', 'Priya Castell'],
    ['Marcus Oyelarn', 'Marcus Oyelaran'],
    ['O’Dell', "Fergus O'Dell"],
    ['odell', "Fergus O'Dell"],
    ['zoe', 'Zoë Lindqvist'],
    ['Priya Oyelaran', 'none'],
  ];
  for (const [typed, expected] of cases) {
    test(`"${typed}"`, () => assert.deepEqual(find(typed, people), expected));
  }
});
