import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { createPeopleApi } from './server.ts';

interface Result {
  data: Record<string, any>;
  errors?: { message: string; path?: (string | number)[]; extensions?: { code?: string } }[];
  extensions: { dataCalls: number };
}

const JORDAN = 'jordan-token';

async function query(document: string, options: { token?: string; batching?: boolean } = {}): Promise<Result> {
  const api = createPeopleApi({ batching: options.batching, logging: false });
  const response = await api.fetch('http://localhost/graphql', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(options.token ? { authorization: `Bearer ${options.token}` } : {}),
    },
    body: JSON.stringify({ query: document }),
  });
  return (await response.json()) as Result;
}

const codes = (result: Result) => (result.errors ?? []).map((e) => e.extensions?.code);

const EVENT_ATTENDEES = `{
  me { id company { name } skills }
  event(id: "e1") {
    name
    attendees { speaking person { name title company { name } pastCompanies { name } skills school } }
  }
}`;

describe('one request for everything about an event', () => {
  test('gets the event, its attendees and their backgrounds', async () => {
    const { data, errors } = await query(EVENT_ATTENDEES, { token: JORDAN });
    assert.equal(errors, undefined);
    assert.equal(data.event.name, 'Lakeside Data Summit');
    const helena = data.event.attendees.find((a: any) => a.person.name === 'Helena Ortwin');
    assert.deepEqual(helena, {
      speaking: true,
      person: {
        name: 'Helena Ortwin',
        title: 'Head of Data',
        company: { name: 'Quillfeather Logistics' },
        pastCompanies: [{ name: 'Hollowell Analytics' }],
        skills: ['SQL', 'data pipelines', 'Python'],
        school: 'Calderwick Institute',
      },
    });
  });

  test('batching makes one data call per level instead of one per person', async () => {
    const batched = await query(EVENT_ATTENDEES, { token: JORDAN });
    const unbatched = await query(EVENT_ATTENDEES, { token: JORDAN, batching: false });
    // me, my company, the event, its guest list, the guests, the guests' companies
    assert.equal(batched.extensions.dataCalls, 6);
    // the first four, then 12 guests to check who may be shown, the 11 shown again,
    // their 11 companies and 5 past companies
    assert.equal(unbatched.extensions.dataCalls, 43);
    assert.deepEqual(batched.data, unbatched.data, 'same answer, fewer calls');
  });
});

test('an id that matches nothing is null, not an error', async () => {
  const { data, errors } = await query('{ person(id: "nobody") { name } event(id: "nowhere") { name } }');
  assert.equal(errors, undefined);
  assert.deepEqual(data, { person: null, event: null });
});

describe('who is asking', () => {
  test('the token decides who "me" is', async () => {
    assert.equal((await query('{ me { name } }', { token: JORDAN })).data.me.name, 'Jordan Vale');
    assert.equal((await query('{ me { name } }')).data.me, null);
    assert.equal((await query('{ me { name } }', { token: 'made-up' })).data.me, null);
  });
});

describe('private schedules', () => {
  const TOBIAS = '{ person(id: "p23") { name events { event { name } } } }';
  const INGRID = '{ person(id: "p4") { name events { speaking event { name } } } }';
  const GUESTS = '{ event(id: "e1") { attendees { person { name } } } }';
  const names = (result: Result) => result.data.event.attendees.map((a: any) => a.person.name);

  test('are refused, and the rest of the query still works', async () => {
    const result = await query(TOBIAS, { token: JORDAN });
    assert.deepEqual(result.data.person, { name: 'Tobias Wrenfield', events: null });
    assert.deepEqual(codes(result), ['PRIVATE']);
    assert.equal(result.errors?.[0].message, 'Tobias Wrenfield keeps their schedule private.');
  });

  test('are left out of the guest list, so it gives nothing away', async () => {
    assert.ok(!names(await query(GUESTS, { token: JORDAN })).includes('Tobias Wrenfield'));
    assert.ok(!names(await query(GUESTS)).includes('Tobias Wrenfield'));
  });

  test('can be seen by colleagues, and by nobody who is not signed in', async () => {
    const asJordan = await query(INGRID, { token: JORDAN });
    assert.deepEqual(
      asJordan.data.person.events,
      [
        { speaking: false, event: { name: 'Lakeside Data Summit' } },
        { speaking: false, event: { name: 'Larkhollow Leaders Retreat' } },
      ],
    );
    assert.ok(names(await query(GUESTS, { token: JORDAN })).includes('Ingrid Tallow'));

    assert.deepEqual(codes(await query(INGRID)), ['PRIVATE']);
    assert.ok(!names(await query(GUESTS)).includes('Ingrid Tallow'));
  });

  test("can't be reached by nesting through other people's events", async () => {
    const result = await query(
      '{ events { name attendees { person { name events { event { name attendees { person { name } } } } } } } }',
      { token: JORDAN },
    );
    assert.equal(result.errors, undefined);
    assert.ok(JSON.stringify(result.data).includes('Helena Ortwin'), 'the query does reach people');
    assert.ok(!JSON.stringify(result.data).includes('Tobias Wrenfield'));
  });
});
