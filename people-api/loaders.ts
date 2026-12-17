import DataLoader from 'dataloader';
import type { Attendance, Company, EventRecord, Person } from './data.ts';
import type { Store } from './store.ts';

/**
 * The fix for the N+1 problem.
 *
 * GraphQL fills in a field once per parent. Ask for 12 attendees and their companies, and the
 * company resolver runs 12 times: one data call for the list, then one more per person.
 *
 * A DataLoader collects every `.load(id)` made at the same moment, then makes one call with all
 * the ids. It also remembers each result until the request ends, so nothing is fetched twice.
 *
 * Loaders are made fresh for every request, so one person's results never reach another's.
 * `batching: false` exists only so the tests can show the difference.
 */
export function createLoaders(store: Store, batching: boolean) {
  const options = batching ? {} : { batch: false, cache: false };

  /** A loader must return one result per id, in the order the ids were given. */
  const oneEach = <T extends { id: string }>(load: (ids: readonly string[]) => Promise<T[]>) =>
    new DataLoader<string, T>(async (ids) => {
      const rows = new Map((await load(ids)).map((row) => [row.id, row]));
      return ids.map((id) => rows.get(id) ?? new Error(`Nothing has the id ${id}`));
    }, options);

  return {
    person: oneEach<Person>(store.getPeople),
    event: oneEach<EventRecord>(store.getEvents),
    company: oneEach<Company>(store.getCompanies),

    guestList: new DataLoader<string, Attendance[]>(async (eventIds) => {
      const rows = await store.attendanceByEvents(eventIds);
      return eventIds.map((id) => rows.filter((row) => row.eventId === id));
    }, options),

    schedule: new DataLoader<string, Attendance[]>(async (personIds) => {
      const rows = await store.attendanceByPeople(personIds);
      return personIds.map((id) => rows.filter((row) => row.personId === id));
    }, options),
  };
}

export type Loaders = ReturnType<typeof createLoaders>;
