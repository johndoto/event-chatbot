import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { makeExecutableSchema } from '@graphql-tools/schema';
import { createYoga, type Plugin } from 'graphql-yoga';
import { viewerFromRequest, type Viewer } from './auth.ts';
import { createLoaders, type Loaders } from './loaders.ts';
import { applyPrivateDirective } from './privacy.ts';
import { resolvers } from './resolvers.ts';
import { createStore, type Store } from './store.ts';

/** Everything a resolver can reach. Made fresh for every request. */
export interface Context {
  viewer: Viewer | null;
  store: Store;
  loaders: Loaders;
}

const typeDefs = readFileSync(new URL('./schema.graphql', import.meta.url), 'utf8');

/** Adds `extensions.dataCalls` to every response: how many data calls the query needed. */
const countDataCalls: Plugin<Context> = {
  onExecute: () => ({
    onExecuteDone({ args, result, setResult }) {
      if (Symbol.asyncIterator in result) return; // streamed results: not used here
      const { calls } = args.contextValue.store;
      setResult({ ...result, extensions: { ...result.extensions, dataCalls: calls } });
    },
  }),
};

/** The GraphQL endpoint. It stands in for the API of a real social network. */
export function createPeopleApi(options: { batching?: boolean; logging?: boolean } = {}) {
  const { batching = true, logging = true } = options;

  return createYoga({
    schema: applyPrivateDirective(makeExecutableSchema({ typeDefs, resolvers })),
    context: ({ request }): Context => {
      const store = createStore();
      return { viewer: viewerFromRequest(request), store, loaders: createLoaders(store, batching) };
    },
    plugins: [countDataCalls],
    logging,
    graphiql: {
      title: 'People API',
      headers: JSON.stringify({ Authorization: 'Bearer jordan-token' }, null, 2),
      defaultQuery: `{
  me { name company { name } skills }
  event(id: "e1") {
    name
    attendees {
      speaking
      person { name title company { name } pastCompanies { name } skills school }
    }
  }
}
`,
    },
  });
}

if (import.meta.main) {
  // 127.0.0.1: only this computer can reach it.
  createServer(createPeopleApi()).listen(4000, '127.0.0.1', () => {
    console.log('People API  http://localhost:4000/graphql  (open it in a browser to try queries)');
  });
}
