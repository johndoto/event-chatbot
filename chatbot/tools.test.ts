import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { testClient } from './testing.ts';
import { runTool, TOOLS } from './tools.ts';

describe('each tool runs its lookup', () => {
  const cases: [tool: string, args: object, expected: string][] = [
    ['find_colleagues', { event: 'Lakeside Data Summit' }, 'Marcus Oyelaran'],
    ['suggest_people', { event: 'Lakeside Data Summit' }, 'Helena Ortwin'],
    ['get_schedule', { person: 'Helena Ortwin' }, 'Amberfall AI Gathering'],
    ['find_shared_events', { person: 'Marcus Oyelaran' }, 'Ironquay Freight Expo'],
    ['find_similar_events', { event: 'Lakeside Data Summit' }, 'Cinderpath Energy Forum'],
    ['get_event', { event: 'Lakeside Data Summit' }, 'Zoë Lindqvist'],
  ];
  for (const [tool, args, expected] of cases) {
    test(tool, async () => {
      const result = await runTool(testClient(), tool, args);
      assert.equal(result.status, 'ok');
      assert.ok(JSON.stringify(result).includes(expected));
    });
  }

  test('and the model is told about exactly these six', () => {
    assert.deepEqual(TOOLS.map((tool) => tool.function.name).sort(), cases.map(([tool]) => tool).sort());
  });
});

describe('a request that makes no sense goes back to the model, not to the API', () => {
  const cases: [why: string, tool: string, args: unknown, message: RegExp][] = [
    ['unknown tool', 'delete_everything', {}, /find_colleagues/],
    ['a name every object has', 'toString', {}, /find_colleagues/],
    ['missing argument', 'find_colleagues', {}, /"event"/],
    ['wrong argument', 'get_schedule', { event: 'Lakeside Data Summit' }, /"person"/],
    ['a number', 'get_schedule', { person: 42 }, /"person"/],
    ['blank text', 'find_colleagues', { event: '   ' }, /"event"/],
    ['very long text', 'find_colleagues', { event: 'x'.repeat(101) }, /"event"/],
    ['no arguments at all', 'find_colleagues', null, /"event"/],
  ];
  for (const [why, tool, args, message] of cases) {
    test(why, async () => {
      const client = testClient();
      const result = await runTool(client, tool, args);
      assert.equal(result.status, 'bad_request');
      assert.match((result as { message: string }).message, message);
      assert.equal(client.calls.length, 0);
    });
  }
});
