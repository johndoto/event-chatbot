import { createPeopleApi } from '../people-api/server.ts';
import { createPeopleClient } from './people-client.ts';

/** For tests only: a client wired straight to the real people API, with no server running. */
export function testClient() {
  const api = createPeopleApi({ logging: false });
  return createPeopleClient({ fetch: async (url, init) => api.fetch(new Request(url, init)) });
}
