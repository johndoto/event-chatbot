import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { events, people } from '../people-api/data.ts';
import {
  findColleagues,
  findSharedEvents,
  findSimilarEvents,
  getEvent,
  getSchedule,
  suggestPeople,
} from './lookups.ts';
import { testClient } from './testing.ts';

const SUMMIT = 'Lakeside Data Summit';

/** Fails the test unless the lookup worked, and narrows the type so the rest can be read. */
function ok<T extends { status: string }>(result: T) {
  assert.equal(result.status, 'ok', JSON.stringify(result));
  return result as Extract<T, { status: 'ok' }>;
}
const names = (items: { name: string }[]) => items.map((item) => item.name);

describe('findColleagues', () => {
  test('finds everyone from my company except me, including a private colleague', async () => {
    const result = ok(await findColleagues(testClient(), { event: SUMMIT }));
    assert.deepEqual(result.event, {
      name: SUMMIT,
      startsOn: '2027-03-18',
      city: 'Port Ellery',
      alreadyHappened: false,
    });
    assert.deepEqual(result.colleagues, [
      { name: 'Priya Raman', title: 'Data Engineer', speaking: true },
      { name: 'Marcus Oyelaran', title: 'Product Manager', speaking: false },
      { name: 'Ingrid Tallow', title: 'Director of Engineering', speaking: false },
    ]);
  });

  test('an event with none of my colleagues gives an empty list, not a problem', async () => {
    assert.deepEqual(ok(await findColleagues(testClient(), { event: 'Copperline Dev Days' })).colleagues, []);
  });

  test('says when the event has already happened', async () => {
    const result = ok(await findColleagues(testClient(), { event: 'Winterlight Logistics Forum' }));
    assert.equal(result.event.alreadyHappened, true);
  });
});

describe('getEvent', () => {
  test('gives the date, place, topics and speakers', async () => {
    const result = ok(await getEvent(testClient(), { event: SUMMIT }));
    assert.equal(result.event.startsOn, '2027-03-18');
    assert.equal(result.event.city, 'Port Ellery');
    assert.deepEqual(result.topics, ['data', 'analytics', 'logistics']);
    assert.deepEqual(names(result.speakers), ['Priya Raman', 'Helena Ortwin', 'Zoë Lindqvist']);
  });

  test('a speaker with a private schedule is left out', async () => {
    assert.ok(!JSON.stringify(await getEvent(testClient(), { event: SUMMIT })).includes('Tobias'));
  });
});

describe('suggestPeople', () => {
  test('gives the best three outside my company, with reasons', async () => {
    const { people: suggested } = ok(await suggestPeople(testClient(), { event: SUMMIT }));
    assert.deepEqual(suggested, [
      {
        name: 'Helena Ortwin',
        title: 'Head of Data',
        company: 'Quillfeather Logistics',
        speaking: true,
        reasons: [
          'used to work at Hollowell Analytics, like you',
          'shares your skills in SQL and data pipelines',
          'also works in logistics',
          'is speaking at the event',
          'has a senior role',
        ],
      },
      {
        name: 'Dmitri Falk',
        title: 'Analytics Lead',
        company: 'Hollowell Analytics',
        speaking: false,
        reasons: [
          'works at Hollowell Analytics, where you used to work',
          'went to Northfen University, like you',
          'shares your skills in SQL',
          'has a senior role',
        ],
      },
      {
        name: 'Amara Nwosu',
        title: 'Staff Engineer',
        company: 'Kestrelmoor Cloud',
        speaking: false,
        reasons: [
          'went to Northfen University, like you',
          'shares your skills in TypeScript and React',
          'has a senior role',
        ],
      },
    ]);
  });
});

describe('getSchedule', () => {
  test("lists someone's events by date, keeping past ones apart", async () => {
    const result = ok(await getSchedule(testClient(), { person: 'marcus' }));
    assert.equal(result.person, 'Marcus Oyelaran');
    assert.deepEqual(names(result.upcoming), [SUMMIT, 'Ironquay Freight Expo', 'Thistledown Robotics Fair']);
    assert.deepEqual(names(result.past), ['Winterlight Logistics Forum']);
  });

  test('says at which events they are speaking', async () => {
    const result = ok(await getSchedule(testClient(), { person: 'helena' }));
    assert.deepEqual(
      result.upcoming.map((event) => [event.name, event.speaking]),
      [[SUMMIT, true], ['Saltmarsh Analytics Meetup', false], ['Amberfall AI Gathering', false]],
    );
  });

  for (const typed of ['me', 'myself', 'I', 'Me ']) {
    test(`"${typed}" means the person asking`, async () => {
      assert.equal(ok(await getSchedule(testClient(), { person: typed })).person, 'Jordan Vale');
    });
  }
});

test('findSharedEvents lists only events we both go to, keeping past ones apart', async () => {
  const result = ok(await findSharedEvents(testClient(), { person: 'Marcus Oyelaran' }));
  assert.deepEqual(names(result.upcoming), [SUMMIT, 'Ironquay Freight Expo']);
  assert.deepEqual(names(result.past), ['Winterlight Logistics Forum']);
});

test('findSimilarEvents lists events with two or more topics in common, by date when tied', async () => {
  const result = ok(await findSimilarEvents(testClient(), { event: SUMMIT }));
  assert.deepEqual(
    result.events.map((e) => [e.name, e.sharedTopics]),
    [
      ['Saltmarsh Analytics Meetup', ['data', 'analytics']],
      ['Ironquay Freight Expo', ['analytics', 'logistics']],
      ['Cinderpath Energy Forum', ['data', 'analytics']],
    ],
  );
});

describe('when extra details come with the name', () => {
  test('a company picks out the right person', async () => {
    for (const person of ['Priya from Hollowell', 'priya at hollowell analytics', 'Priya Castell, Hollowell']) {
      assert.equal(ok(await getSchedule(testClient(), { person })).person, 'Priya Castell', person);
    }
  });

  test('a city does not hide the event', async () => {
    const result = ok(await findColleagues(testClient(), { event: 'Lakeside Data Summit in Port Ellery' }));
    assert.equal(result.event.name, SUMMIT);
  });

  test('a company or city alone names nobody and nothing', async () => {
    assert.equal((await getSchedule(testClient(), { person: 'Hollowell' })).status, 'no_match');
    assert.equal((await findColleagues(testClient(), { event: 'Port Ellery' })).status, 'no_match');
  });

  test('the wrong company still finds nobody', async () => {
    assert.equal((await getSchedule(testClient(), { person: 'Marcus from Hollowell' })).status, 'no_match');
  });
});

describe('when the name is not clear-cut', () => {
  test('nothing matches', async () => {
    assert.deepEqual(await findColleagues(testClient(), { event: 'Moonbase Expo' }), {
      status: 'no_match',
      kind: 'event',
      asked: 'Moonbase Expo',
    });
  });

  test('two events match', async () => {
    assert.deepEqual(await suggestPeople(testClient(), { event: 'lakeside' }), {
      status: 'more_than_one',
      kind: 'event',
      asked: 'lakeside',
      options: ['Lakeside Data Summit', 'Lakeside Design Week'],
    });
  });

  test('two people match, so their companies tell them apart', async () => {
    assert.deepEqual(await getSchedule(testClient(), { person: 'priya' }), {
      status: 'more_than_one',
      kind: 'person',
      asked: 'priya',
      options: ['Priya Raman (Brightwater Freight Tools)', 'Priya Castell (Hollowell Analytics)'],
    });
  });
});

describe('private schedules', () => {
  test('are reported as private', async () => {
    const expected = { status: 'private', person: 'Tobias Wrenfield' };
    assert.deepEqual(await getSchedule(testClient(), { person: 'tobias' }), expected);
    assert.deepEqual(await findSharedEvents(testClient(), { person: 'tobias' }), expected);
  });

  test('never show up in any other answer, whatever is asked', async () => {
    const client = testClient();
    for (const { name: event } of events) {
      for (const lookup of [findColleagues, suggestPeople, findSimilarEvents, getEvent]) {
        assert.ok(!JSON.stringify(await lookup(client, { event })).includes('Tobias'), event);
      }
    }
    for (const { name: person } of people.filter((p) => p.name !== 'Tobias Wrenfield')) {
      for (const lookup of [getSchedule, findSharedEvents]) {
        assert.ok(!JSON.stringify(await lookup(client, { person })).includes('Tobias'), person);
      }
    }
  });
});
