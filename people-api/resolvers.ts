import { TODAY, type Attendance, type EventRecord, type Person } from './data.ts';
import { canSeeSchedule } from './privacy.ts';
import type { Context } from './server.ts';

/**
 * Where each field's data comes from. Fields not listed here (a person's name, an event's city)
 * are read straight off the object.
 *
 * Anything that runs once per person or event goes through a loader: see loaders.ts.
 */
export const resolvers = {
  Query: {
    today: () => TODAY,
    me: (_: unknown, __: unknown, { viewer, loaders }: Context) =>
      viewer ? loaders.person.load(viewer.personId) : null,
    people: (_: unknown, __: unknown, { store }: Context) => store.listPeople(),
    person: async (_: unknown, { id }: { id: string }, { store }: Context) =>
      (await store.getPeople([id]))[0] ?? null,
    events: (_: unknown, __: unknown, { store }: Context) => store.listEvents(),
    event: async (_: unknown, { id }: { id: string }, { store }: Context) =>
      (await store.getEvents([id]))[0] ?? null,
  },

  Person: {
    company: (person: Person, _: unknown, { loaders }: Context) => loaders.company.load(person.companyId),
    pastCompanies: (person: Person, _: unknown, { loaders }: Context) =>
      Promise.all(person.pastCompanyIds.map((id) => loaders.company.load(id))),
    // Marked @private in the schema, so privacy.ts checks the caller before this runs.
    events: (person: Person, _: unknown, { loaders }: Context) => loaders.schedule.load(person.id),
  },

  Event: {
    async attendees(event: EventRecord, _: unknown, { viewer, loaders }: Context) {
      const rows = await loaders.guestList.load(event.id);
      const guests = await Promise.all(rows.map((row) => loaders.person.load(row.personId)));
      // Without this, the guest list would reveal what the @private field refuses to.
      return rows.filter((_, i) => canSeeSchedule(viewer, guests[i]));
    },
  },

  Attendance: {
    person: (row: Attendance, _: unknown, { loaders }: Context) => loaders.person.load(row.personId),
    event: (row: Attendance, _: unknown, { loaders }: Context) => loaders.event.load(row.eventId),
  },
};
