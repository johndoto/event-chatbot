import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, test } from 'node:test';
import { ModelUnavailable, type AskModel } from './model.ts';
import { createPeopleClient } from './people-client.ts';
import { createChatServer } from './server.ts';
import { scriptedModel, testClient, wants } from './testing.ts';

let stop = () => {};
afterEach(() => stop());

/** Starts a chat server on a free port and returns a way to ask it things. */
async function start(askModel: AskModel, createClient = testClient) {
  const server = createChatServer({ askModel, createClient });
  await new Promise<void>((ready) => server.listen(0, '127.0.0.1', ready));
  stop = () => server.close();
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  const post = async (body: string, type = 'application/json') => {
    const response = await fetch(`${url}/api/ask`, { method: 'POST', headers: { 'content-type': type }, body });
    return { status: response.status, body: (await response.json()) as any };
  };
  return { url, post, ask: (session: string, question: string) => post(JSON.stringify({ session, question })) };
}

describe('asking a question', () => {
  test('returns the answer, the lookups and the GraphQL behind it', async () => {
    const { askModel } = scriptedModel(
      { tool_calls: [wants('find_colleagues', { event: 'Lakeside Data Summit' })] },
      { content: 'Three colleagues.' },
    );
    const { status, body } = await (await start(askModel)).ask('s1', 'who is going?');
    assert.equal(status, 200);
    assert.equal(body.text, 'Three colleagues.');
    assert.equal(body.steps[0].tool, 'find_colleagues');
    assert.ok(body.calls.some((call: any) => call.query.includes('EventAttendees')));
  });

  test('a session remembers what was said, and other sessions never see it', async () => {
    const { askModel, sent } = scriptedModel({ content: 'ok' });
    const chat = await start(askModel);
    await chat.ask('s1', 'first question');
    await chat.ask('s1', 'second question');
    await chat.ask('s2', 'someone else');
    const saw = (i: number) => sent[i].some((m) => m.content === 'first question');
    assert.deepEqual([saw(1), saw(2)], [true, false]);
  });

  test('the page itself is served', async () => {
    const response = await fetch((await start(scriptedModel({}).askModel)).url);
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type')!, /text\/html/);
  });
});

describe('questions it will not take', () => {
  const good = { session: 's1', question: 'hi' };
  const cases: [why: string, body: string, type?: string][] = [
    ['blank', JSON.stringify({ ...good, question: '  ' })],
    ['over 500 characters', JSON.stringify({ ...good, question: 'x'.repeat(501) })],
    ['no session', JSON.stringify({ question: 'hi' })],
    ['not JSON', 'hello'],
    ['null', 'null'],
    // A web page elsewhere could send plain text here without asking the browser first.
    ['sent as plain text', JSON.stringify(good), 'text/plain'],
  ];
  for (const [why, body, type] of cases) {
    test(why, async () => {
      const { askModel, sent } = scriptedModel({ content: 'ok' });
      const reply = await (await start(askModel)).post(body, type);
      assert.equal(reply.status, 400);
      assert.ok(reply.body.error.length > 0);
      assert.equal(sent.length, 0, 'the model is not bothered');
    });
  }
});

describe('when something is down', () => {
  test('the error says what to do, and the next question still works', async () => {
    const { askModel, sent } = scriptedModel({ content: 'Back again.' });
    let broken = true;
    const flaky: AskModel = (messages, tools) => {
      if (broken) return Promise.reject(new ModelUnavailable('Start the Ollama app.'));
      return askModel(messages, tools);
    };
    const chat = await start(flaky);

    const failed = await chat.ask('s1', 'lost question');
    assert.equal(failed.status, 503);
    assert.equal(failed.body.error, 'Start the Ollama app.');

    broken = false;
    assert.equal((await chat.ask('s1', 'hello again')).body.text, 'Back again.');
    assert.ok(!JSON.stringify(sent[0]).includes('lost question'));
  });

  test('a stopped people API says how to start it', async () => {
    const nobodyHome = () => createPeopleClient({ url: 'http://127.0.0.1:9/graphql' });
    const reply = await (await start(scriptedModel({ content: 'ok' }).askModel, nobodyHome)).ask('s1', 'hi');
    assert.equal(reply.status, 503);
    assert.match(reply.body.error, /npm run api/);
  });
});
