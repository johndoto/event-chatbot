import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { ask, COULD_NOT_ANSWER } from './chatbot.ts';
import { scriptedModel, testClient, wants } from './testing.ts';

const SUMMIT = { event: 'Lakeside Data Summit' };

describe('the loop', () => {
  test('an answer with no lookup comes straight back', async () => {
    const { askModel } = scriptedModel({ content: 'Hello!' });
    const reply = await ask('hi', [], { askModel, client: testClient() });
    assert.equal(reply.text, 'Hello!');
    assert.deepEqual(reply.steps, []);
  });

  test('a lookup runs, and the model gets its result', async () => {
    const request = { thinking: 'hmm', tool_calls: [wants('find_colleagues', SUMMIT)] };
    const { askModel, sent } = scriptedModel(request, { content: 'Priya, Marcus and Ingrid.' });
    const reply = await ask('who is going?', [], { askModel, client: testClient() });

    assert.equal(reply.text, 'Priya, Marcus and Ingrid.');
    assert.equal(reply.steps.length, 1);
    assert.equal(reply.steps[0].tool, 'find_colleagues');
    assert.deepEqual(reply.steps[0].args, SUMMIT);

    const [, itsRequest, result] = sent[1].slice(-3);
    assert.deepEqual(itsRequest, { role: 'assistant', content: '', ...request }, 'sent back unchanged');
    assert.equal(result.role, 'tool');
    assert.equal(result.tool_name, 'find_colleagues');
    assert.deepEqual(JSON.parse(result.content), reply.steps[0].result);
    assert.ok(result.content.includes('Marcus Oyelaran'));
  });

  test('two lookups in one message both run, in order', async () => {
    const { askModel, sent } = scriptedModel(
      { tool_calls: [wants('find_colleagues', SUMMIT), wants('suggest_people', SUMMIT)] },
      { content: 'Done.' },
    );
    const reply = await ask('tell me everything', [], { askModel, client: testClient() });
    assert.deepEqual(reply.steps.map((s) => s.tool), ['find_colleagues', 'suggest_people']);
    assert.deepEqual(sent[1].slice(-2).map((m) => m.tool_name), ['find_colleagues', 'suggest_people']);
  });

  test('a bad request goes back to the model, which can try again', async () => {
    const { askModel, sent } = scriptedModel(
      { tool_calls: [wants('find_colleagues', {})] },
      { tool_calls: [wants('find_colleagues', SUMMIT)] },
      { content: 'Got it.' },
    );
    const reply = await ask('who is going?', [], { askModel, client: testClient() });
    assert.equal(reply.text, 'Got it.');
    assert.match(sent[1].at(-1)!.content, /bad_request/);
  });

  test('a model that never stops looking things up is cut off after 5 rounds', async () => {
    const { askModel, sent } = scriptedModel({ tool_calls: [wants('find_colleagues', SUMMIT)] });
    const reply = await ask('who is going?', [], { askModel, client: testClient() });
    assert.equal(sent.length, 5);
    assert.equal(reply.text, COULD_NOT_ANSWER);
  });

  test('an empty reply becomes a plain "could not answer"', async () => {
    const { askModel } = scriptedModel({ content: ' \n ' });
    assert.equal((await ask('hi', [], { askModel, client: testClient() })).text, COULD_NOT_ANSWER);
  });
});

describe('the conversation', () => {
  test('the model is told who is asking and what day it is', async () => {
    const { askModel, sent } = scriptedModel({ content: 'Hi.' });
    await ask('hi', [], { askModel, client: testClient() });
    const [system, question] = sent[0];
    assert.equal(system.role, 'system');
    for (const fact of ['Jordan Vale', 'Brightwater Freight Tools', '2027-03-01']) {
      assert.ok(system.content.includes(fact), fact);
    }
    assert.deepEqual(question, { role: 'user', content: 'hi' });
  });

  test('a follow-up carries on from what was said before', async () => {
    const client = testClient();
    const first = scriptedModel(
      { tool_calls: [wants('get_schedule', { person: 'priya' })] },
      { content: 'Which Priya: Raman or Castell?' },
    );
    const { messages } = await ask("what's priya going to?", [], { askModel: first.askModel, client });

    const second = scriptedModel({ content: 'Priya Castell is going to...' });
    const reply = await ask('the one at Hollowell', messages, { askModel: second.askModel, client });

    const said = second.sent[0].map((m) => m.content);
    assert.ok(said.includes("what's priya going to?"));
    assert.ok(said.includes('Which Priya: Raman or Castell?'));
    assert.equal(said.at(-1), 'the one at Hollowell');
    assert.equal(second.sent[0].filter((m) => m.role === 'system').length, 1);
    assert.equal(reply.messages.at(-1)!.content, 'Priya Castell is going to...');
  });

  test("giving up leaves a conversation the next question can still use", async () => {
    const { askModel } = scriptedModel({ content: '' });
    const { messages } = await ask('hi', [], { askModel, client: testClient() });
    assert.deepEqual(messages.at(-1), { role: 'assistant', content: COULD_NOT_ANSWER });
  });
});
