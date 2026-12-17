import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createOllama, ModelUnavailable, type Message, type Tool } from './model.ts';

const question: Message[] = [{ role: 'user', content: 'hi' }];
const tools: Tool[] = [
  { type: 'function', function: { name: 'look', description: 'Looks.', parameters: { type: 'object' } } },
];

/** A fake Ollama that gives one response and keeps the request it got. */
function fakeOllama(status: number, body: object) {
  const requests: { url: string; body: any }[] = [];
  const fakeFetch: typeof fetch = async (url, init) => {
    requests.push({ url: String(url), body: JSON.parse(String(init?.body)) });
    return Response.json(body, { status });
  };
  return { fetch: fakeFetch, requests };
}

test('sends the conversation and tools, and returns the next message', async () => {
  const message = { role: 'assistant', content: 'Hello!' };
  const ollama = fakeOllama(200, { model: 'm', message, done: true });
  const askModel = createOllama({ model: 'm', seed: 7, fetch: ollama.fetch });

  assert.deepEqual(await askModel(question, tools), message);
  assert.equal(ollama.requests[0].url, 'http://127.0.0.1:11434/api/chat');
  assert.deepEqual(ollama.requests[0].body, {
    model: 'm',
    messages: question,
    tools,
    stream: false,
    think: false,
    options: { temperature: 0.2, num_ctx: 8192, seed: 7 },
  });
});

test('without a seed, answers may vary, so none is sent', async () => {
  const ollama = fakeOllama(200, { message: { role: 'assistant', content: 'Hello!' } });
  await createOllama({ model: 'm', fetch: ollama.fetch })(question, tools);
  assert.ok(!('seed' in ollama.requests[0].body.options));
});

test('can require replies in a given JSON shape', async () => {
  const ollama = fakeOllama(200, { message: { role: 'assistant', content: '{}' } });
  const format = { type: 'object', properties: { correct: { type: 'boolean' } } };
  await createOllama({ model: 'm', format, fetch: ollama.fetch })(question, tools);
  assert.deepEqual(ollama.requests[0].body.format, format);
});

test('says how to start Ollama when nothing is listening', async () => {
  const askModel = createOllama({ model: 'm', url: 'http://127.0.0.1:9' });
  await assert.rejects(askModel(question, tools), (error) => {
    assert.ok(error instanceof ModelUnavailable);
    assert.match(error.message, /Start the Ollama app/);
    return true;
  });
});

test('gives the download command when the model is missing', async () => {
  const ollama = fakeOllama(404, { error: "model 'm' not found" });
  await assert.rejects(createOllama({ model: 'm', fetch: ollama.fetch })(question, tools), (error) => {
    assert.ok(error instanceof ModelUnavailable);
    assert.match(error.message, /ollama pull m/);
    return true;
  });
});

test('passes on any other Ollama error', async () => {
  const ollama = fakeOllama(500, { error: 'out of memory' });
  await assert.rejects(createOllama({ model: 'm', fetch: ollama.fetch })(question, tools), /out of memory/);
});
