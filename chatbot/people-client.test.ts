import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import * as client from './people-client.ts';
import { testClient } from './testing.ts';

describe('the fixed queries', () => {
  const queries: [name: string, query: string, variables: Record<string, unknown>][] = [
    ['ME', client.ME, {}],
    ['EVENT_NAMES', client.EVENT_NAMES, {}],
    ['PEOPLE_NAMES', client.PEOPLE_NAMES, {}],
    ['EVENT_TOPICS', client.EVENT_TOPICS, {}],
    ['EVENT_ATTENDEES', client.EVENT_ATTENDEES, { id: 'e1' }],
    ['PERSON_SCHEDULE', client.PERSON_SCHEDULE, { id: 'p3' }],
    ['SHARED_SCHEDULES', client.SHARED_SCHEDULES, { id: 'p3' }],
  ];
  for (const [name, query, variables] of queries) {
    test(`${name} works against the real schema, signed in as Jordan`, async () => {
      const { data, errorCodes } = await testClient().request<Record<string, unknown>>(query, variables);
      assert.deepEqual(errorCodes, []);
      for (const [field, value] of Object.entries(data)) assert.ok(value, `${field} is empty`);
    });
  }
});

describe('the client', () => {
  test('keeps every call with its response, so it can be shown later', async () => {
    const people = testClient();
    await people.request(client.ME);
    await people.request(client.PERSON_SCHEDULE, { id: 'p3' });
    assert.equal(people.calls.length, 2);
    assert.equal(people.calls[1].query, client.PERSON_SCHEDULE);
    assert.deepEqual(people.calls[1].variables, { id: 'p3' });
    assert.ok(JSON.stringify(people.calls[1].response).includes('Marcus Oyelaran'));
  });

  test('reports a private schedule without throwing', async () => {
    const { errorCodes } = await testClient().request(client.PERSON_SCHEDULE, { id: 'p23' });
    assert.deepEqual(errorCodes, ['PRIVATE']);
  });

  test('throws on any other error, so a broken query is never mistaken for an empty answer', async () => {
    await assert.rejects(testClient().request('{ nonsense }'), /nonsense/);
  });

  test('says how to start the API when nothing is listening', async () => {
    // Port 9 is the old "discard" port: nothing answers there.
    const people = client.createPeopleClient({ url: 'http://127.0.0.1:9/graphql' });
    await assert.rejects(people.request(client.ME), (error) => {
      assert.ok(error instanceof client.PeopleApiDown);
      assert.match(error.message, /npm run api/);
      return true;
    });
  });
});
