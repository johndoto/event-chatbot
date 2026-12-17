import {
  attendance,
  companies,
  events,
  people,
  type Attendance,
  type Company,
  type EventRecord,
  type Person,
} from './data.ts';

/**
 * Stands in for a database, so the example runs with no setup. The methods take lists of ids, like
 * `SELECT ... WHERE id IN (...)`: that's what lets loaders.ts fetch many rows in one call.
 *
 * `calls` counts every query, so the tests can show what batching saves.
 */
export function createStore() {
  const store = {
    calls: 0,
    async listPeople(): Promise<Person[]> {
      store.calls++;
      return people;
    },
    async listEvents(): Promise<EventRecord[]> {
      store.calls++;
      return events;
    },
    async getPeople(ids: readonly string[]): Promise<Person[]> {
      store.calls++;
      return people.filter((p) => ids.includes(p.id));
    },
    async getEvents(ids: readonly string[]): Promise<EventRecord[]> {
      store.calls++;
      return events.filter((e) => ids.includes(e.id));
    },
    async getCompanies(ids: readonly string[]): Promise<Company[]> {
      store.calls++;
      return companies.filter((c) => ids.includes(c.id));
    },
    async attendanceByEvents(eventIds: readonly string[]): Promise<Attendance[]> {
      store.calls++;
      return attendance.filter((a) => eventIds.includes(a.eventId));
    },
    async attendanceByPeople(personIds: readonly string[]): Promise<Attendance[]> {
      store.calls++;
      return attendance.filter((a) => personIds.includes(a.personId));
    },
  };
  return store;
}

export type Store = ReturnType<typeof createStore>;
