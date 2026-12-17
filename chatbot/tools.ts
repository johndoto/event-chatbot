import {
  findColleagues,
  findSharedEvents,
  findSimilarEvents,
  getEvent,
  getSchedule,
  suggestPeople,
  type LookupResult,
} from './lookups.ts';
import type { Tool } from './model.ts';
import type { PeopleClient } from './people-client.ts';

/**
 * The bridge between the model and the lookups. TOOLS tells the model what it can ask for;
 * runTool checks what it asked and runs it. The model only ever sends text: it can't run anything.
 */

interface Lookup {
  description: string;
  /** Every lookup takes one name: an event's or a person's. */
  input: 'event' | 'person';
  run: (client: PeopleClient, name: string) => Promise<LookupResult>;
}

const LOOKUPS: Record<string, Lookup> = {
  get_event: {
    // The list leaves out private speakers, so it can't show that one person is NOT speaking.
    description:
      'Get one event: its date, city, topics and speakers. Do not use it to check whether one named person ' +
      'is going or speaking: use get_schedule for that person instead.',
    input: 'event',
    run: (client, event) => getEvent(client, { event }),
  },
  find_colleagues: {
    description: "Find which of the user's colleagues (people at the same company) are going to an event.",
    input: 'event',
    run: (client, event) => findColleagues(client, { event }),
  },
  suggest_people: {
    description:
      'Find the most useful people for the user to meet or connect with at an event, with the reasons. ' +
      'Use it for questions about important people, networking, or who has a similar background.',
    input: 'event',
    run: (client, event) => suggestPeople(client, { event }),
  },
  get_schedule: {
    description:
      'Check one named person: every event they are going to or have been to, whether or not the user is going ' +
      'too, and whether they are speaking at each. Use "me" for the user.',
    input: 'person',
    run: (client, person) => getSchedule(client, { person }),
  },
  find_shared_events: {
    description: 'List the events that both the user and one other person are going to or have been to. ' +
      'Use it when the question is about the two of them being in the same place.',
    input: 'person',
    run: (client, person) => findSharedEvents(client, { person }),
  },
  find_similar_events: {
    description: 'List upcoming events that are similar to an event, with the topics they share.',
    input: 'event',
    run: (client, event) => findSimilarEvents(client, { event }),
  },
};

export const TOOLS: Tool[] = Object.entries(LOOKUPS).map(([name, { description, input }]) => ({
  type: 'function',
  function: {
    name,
    description,
    parameters: {
      type: 'object',
      properties: { [input]: { type: 'string', description: `Only the ${input}'s name, as the user typed it.` } },
      required: [input],
    },
  },
}));

export type ToolResult = LookupResult | { status: 'bad_request'; message: string };

const badRequest = (message: string): ToolResult => ({ status: 'bad_request', message });

export async function runTool(client: PeopleClient, name: string, args: unknown): Promise<ToolResult> {
  if (!Object.hasOwn(LOOKUPS, name)) {
    return badRequest(`There is no "${name}". Use one of: ${Object.keys(LOOKUPS).join(', ')}.`);
  }
  const { input, run } = LOOKUPS[name];
  const value = (args as Record<string, unknown> | null)?.[input];
  if (typeof value !== 'string' || value.trim() === '' || value.length > 100) {
    return badRequest(`"${input}" must be the ${input}'s name, as text of 1 to 100 characters.`);
  }
  return run(client, value);
}
