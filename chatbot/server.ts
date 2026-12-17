import { readFileSync } from 'node:fs';
import { createServer, type IncomingMessage } from 'node:http';
import { ask } from './chatbot.ts';
import { createOllama, DEFAULT_MODEL, ModelUnavailable, type AskModel, type Message } from './model.ts';
import { createPeopleClient, PeopleApiDown, type PeopleClient } from './people-client.ts';

const MAX_QUESTION = 500;

/** Serves the chat page, and answers the questions it sends to /api/ask. */
export function createChatServer(deps: { askModel: AskModel; createClient: () => PeopleClient }) {
  /** What each open page has said so far. Forgotten when the server stops. */
  const conversations = new Map<string, Message[]>();

  async function answer(request: IncomingMessage): Promise<{ status: number; body: object }> {
    const input = await readQuestion(request);
    if ('error' in input) return { status: 400, body: input };

    const client = deps.createClient();
    try {
      const history = conversations.get(input.session) ?? [];
      const { text, steps, messages } = await ask(input.question, history, { askModel: deps.askModel, client });
      // Saved only now, so a question that failed leaves no trace in the conversation.
      conversations.set(input.session, messages);
      return { status: 200, body: { text, steps, calls: client.calls } };
    } catch (error) {
      if (error instanceof ModelUnavailable || error instanceof PeopleApiDown) {
        return { status: 503, body: { error: error.message } };
      }
      console.error(error);
      return { status: 500, body: { error: 'Something went wrong. The terminal has the details.' } };
    }
  }

  return createServer(async (request, response) => {
    if (request.method === 'GET' && request.url === '/') {
      response.setHeader('content-type', 'text/html; charset=utf-8');
      response.end(readFileSync(new URL('./chat.html', import.meta.url)));
    } else if (request.method === 'POST' && request.url === '/api/ask') {
      const { status, body } = await answer(request);
      response.writeHead(status, { 'content-type': 'application/json' });
      response.end(JSON.stringify(body));
    } else {
      response.writeHead(404).end();
    }
  });
}

async function readQuestion(
  request: IncomingMessage,
): Promise<{ session: string; question: string } | { error: string }> {
  // Browsers let any website post plain text to localhost, but not JSON. So only JSON is accepted.
  if (!request.headers['content-type']?.startsWith('application/json')) return { error: 'Send JSON.' };

  let text = '';
  for await (const chunk of request.setEncoding('utf8')) {
    text += chunk;
    if (text.length > 10_000) return { error: 'That is too long.' };
  }

  let body: { session?: unknown; question?: unknown } | null;
  try {
    body = JSON.parse(text);
  } catch {
    return { error: 'That is not valid JSON.' };
  }
  const { session, question } = body ?? {};
  if (typeof session !== 'string' || session === '') return { error: 'The session is missing.' };
  if (typeof question !== 'string' || question.trim() === '') return { error: 'Type a question first.' };
  if (question.length > MAX_QUESTION) return { error: `Keep it under ${MAX_QUESTION} characters.` };
  return { session, question: question.trim() };
}

if (import.meta.main) {
  const model = process.env.MODEL ?? DEFAULT_MODEL;
  const server = createChatServer({ askModel: createOllama({ model }), createClient: createPeopleClient });
  // 127.0.0.1: only this computer can reach it.
  server.listen(4100, '127.0.0.1', () => console.log(`Chat        http://localhost:4100  (model: ${model})`));
}
