import { getDirective, MapperKind, mapSchema } from '@graphql-tools/utils';
import { defaultFieldResolver, GraphQLError, type GraphQLSchema } from 'graphql';
import type { Viewer } from './auth.ts';
import type { Person } from './data.ts';
import type { Context } from './server.ts';

/** The one privacy rule: a private schedule is only for people at the same company. */
export function canSeeSchedule(viewer: Viewer | null, person: Person): boolean {
  return !person.schedulePrivate || viewer?.companyId === person.companyId;
}

/**
 * Turns `@private` in schema.graphql into a real check. Each field that carries it gets its
 * resolver wrapped, so the rule runs before any data is loaded.
 *
 * A refused field becomes null and adds an entry to `errors`; the rest of the query still works.
 */
export function applyPrivateDirective(schema: GraphQLSchema): GraphQLSchema {
  return mapSchema(schema, {
    [MapperKind.OBJECT_FIELD]: (field) => {
      if (!getDirective(schema, field, 'private')) return field;

      const resolve = field.resolve ?? defaultFieldResolver;
      return {
        ...field,
        resolve(person: Person, args, context: Context, info) {
          if (!canSeeSchedule(context.viewer, person)) {
            throw new GraphQLError(`${person.name} keeps their schedule private.`, {
              extensions: { code: 'PRIVATE' },
            });
          }
          return resolve(person, args, context, info);
        },
      };
    },
  });
}
