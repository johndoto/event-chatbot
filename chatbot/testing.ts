import { createPeopleApi } from '../people-api/server.ts';
import type { AskModel, Message, ToolCall } from './model.ts';
import { createPeopleClient } from './people-client.ts';

/** For tests only: a client wired straight to the real people API, with no server running. */
export function testClient() {
  const api = createPeopleApi({ logging: false });
  return createPeopleClient({ fetch: async (url, init) => api.fetch(new Request(url, init)) });
}

/** For tests only: a "model" that gives the same replies in order and remembers what it was sent. */
export function scriptedModel(...replies: Partial<Message>[]) {
  const sent: Message[][] = [];
  const askModel: AskModel = async (messages) => {
    sent.push(structuredClone(messages));
    // The last reply repeats, so a script can also be a model that never stops.
    const reply = replies[Math.min(sent.length, replies.length) - 1];
    return { role: 'assistant', content: '', ...reply };
  };
  return { askModel, sent };
}

/** A model reply that asks for a lookup. */
export const wants = (name: string, args: Record<string, unknown>): ToolCall => ({
  function: { name, arguments: args },
});
