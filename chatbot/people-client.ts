/**
 * How the chatbot talks to the people API: a few fixed GraphQL queries and one function that
 * sends them. The model never writes a query. It picks a lookup, and the lookup picks from these.
 */

export const ME = `query Me {
  today
  me { id name title company { name } }
}`;

export const EVENT_NAMES = `query EventNames {
  events { id name city }
}`;

export const PEOPLE_NAMES = `query PeopleNames {
  people { id name company { name } }
}`;

export const EVENT_TOPICS = `query EventTopics {
  today
  events { id name topics city startsOn }
}`;

export const EVENT_ATTENDEES = `query EventAttendees($id: ID!) {
  today
  me { id name senior company { name industry } pastCompanies { name } skills school }
  event(id: $id) {
    name city startsOn topics
    attendees {
      speaking
      person { id name title senior company { name industry } pastCompanies { name } skills school }
    }
  }
}`;

export const PERSON_SCHEDULE = `query PersonSchedule($id: ID!) {
  today
  person(id: $id) { name events { speaking event { name city startsOn } } }
}`;

export const SHARED_SCHEDULES = `query SharedSchedules($id: ID!) {
  today
  me { events { event { name } } }
  person(id: $id) { name events { speaking event { name city startsOn } } }
}`;

/** One request and what came back, kept so the chat page and the score can show it. */
export interface GraphQLCall {
  query: string;
  variables: Record<string, unknown>;
  response: unknown;
}

export interface PeopleClient {
  calls: GraphQLCall[];
  request<T>(query: string, variables?: Record<string, unknown>): Promise<{ data: T; errorCodes: string[] }>;
}

export class PeopleApiDown extends Error {
  constructor() {
    super("The people API isn't running. Start it with: npm run api");
  }
}

interface GraphQLResponse<T> {
  data: T;
  errors?: { message: string; extensions?: { code?: string } }[];
}

export function createPeopleClient(
  options: { url?: string; token?: string; fetch?: typeof fetch } = {},
): PeopleClient {
  const { url = 'http://127.0.0.1:4000/graphql', token = 'jordan-token', fetch: send = fetch } = options;
  const calls: GraphQLCall[] = [];

  return {
    calls,
    async request<T>(query: string, variables: Record<string, unknown> = {}) {
      const reply = await send(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
        body: JSON.stringify({ query, variables }),
      }).catch(() => {
        throw new PeopleApiDown();
      });
      const response = (await reply.json()) as GraphQLResponse<T>;
      calls.push({ query, variables, response });

      // PRIVATE is an answer the chatbot can give. Anything else is a bug, so don't hide it.
      const errors = response.errors ?? [];
      const unexpected = errors.find((error) => error.extensions?.code !== 'PRIVATE');
      if (unexpected) throw new Error(`People API: ${unexpected.message}`);
      return { data: response.data, errorCodes: errors.map(() => 'PRIVATE') };
    },
  };
}
