import { matchName } from './match.ts';
import {
  EVENT_ATTENDEES,
  EVENT_NAMES,
  EVENT_TOPICS,
  ME,
  PEOPLE_NAMES,
  PERSON_SCHEDULE,
  SHARED_SCHEDULES,
  type PeopleClient,
} from './people-client.ts';
import { rankPeople, type Background } from './rank.ts';

/**
 * The questions the chatbot can look up. Plain functions with no AI: each takes a name as the
 * user typed it, gets the facts from the people API and works out the answer.
 *
 * When a name isn't clear-cut they say so instead of guessing, and the model passes that on.
 */

export interface EventInfo {
  name: string;
  startsOn: string;
  city: string;
  alreadyHappened: boolean;
}

export type Problem =
  | { status: 'no_match'; kind: 'event' | 'person'; asked: string }
  | { status: 'more_than_one'; kind: 'event' | 'person'; asked: string; options: string[] }
  | { status: 'private'; person: string };

interface ApiEvent {
  name: string;
  city: string;
  startsOn: string;
}

/** One entry in someone's schedule. */
interface ApiVisit {
  speaking: boolean;
  event: ApiEvent;
}

interface ApiGuest {
  speaking: boolean;
  person: Background & { id: string; title: string };
}

interface EventWithGuests {
  today: string;
  me: Background & { id: string };
  event: ApiEvent & { topics: string[]; attendees: ApiGuest[] };
}

/** Dates are YYYY-MM-DD, so comparing them as text compares them as dates. */
function describeEvent(event: ApiEvent, today: string): EventInfo {
  const { name, startsOn, city } = event;
  return { name, startsOn, city, alreadyHappened: startsOn < today };
}

/**
 * Splits a schedule into what's still to come and what's over, each by date. The past is kept: if it
 * were dropped, the model would take a missing event to mean the person didn't go.
 */
function splitByDate(visits: ApiVisit[], today: string) {
  const events = visits
    .map(({ event, speaking }) => ({ name: event.name, startsOn: event.startsOn, city: event.city, speaking }))
    .sort((a, b) => a.startsOn.localeCompare(b.startsOn));
  return {
    upcoming: events.filter((event) => event.startsOn >= today),
    past: events.filter((event) => event.startsOn < today),
  };
}

async function whichEvent(client: PeopleClient, asked: string): Promise<{ id: string } | Problem> {
  const { data } = await client.request<{ events: { id: string; name: string; city: string }[] }>(EVENT_NAMES);
  const found = matchName(asked, data.events.map((event) => ({ ...event, hint: event.city })));
  if (found.status === 'match') return { id: found.item.id };
  if (found.status === 'none') return { status: 'no_match', kind: 'event', asked };
  return { status: 'more_than_one', kind: 'event', asked, options: found.items.map((event) => event.name) };
}

async function whichPerson(client: PeopleClient, asked: string): Promise<{ id: string } | Problem> {
  if (/^(me|myself|i)$/i.test(asked.trim())) {
    const { data } = await client.request<{ me: { id: string } }>(ME);
    return { id: data.me.id };
  }
  const { data } = await client.request<{ people: { id: string; name: string; company: { name: string } }[] }>(
    PEOPLE_NAMES,
  );
  const found = matchName(asked, data.people.map((person) => ({ ...person, hint: person.company.name })));
  if (found.status === 'match') return { id: found.item.id };
  if (found.status === 'none') return { status: 'no_match', kind: 'person', asked };
  const options = found.items.map((person) => `${person.name} (${person.company.name})`);
  return { status: 'more_than_one', kind: 'person', asked, options };
}

/** When and where is it, what is it about, and who is speaking? */
export async function getEvent(client: PeopleClient, input: { event: string }) {
  const found = await whichEvent(client, input.event);
  if ('status' in found) return found;

  const { data } = await client.request<EventWithGuests>(EVENT_ATTENDEES, { id: found.id });
  const { event, today } = data;
  const speakers = event.attendees
    .filter(({ speaking }) => speaking)
    .map(({ person }) => ({ name: person.name, title: person.title, company: person.company.name }));
  return { status: 'ok' as const, event: describeEvent(event, today), topics: event.topics, speakers };
}

/** Who from my company is going? */
export async function findColleagues(client: PeopleClient, input: { event: string }) {
  const found = await whichEvent(client, input.event);
  if ('status' in found) return found;

  const { data } = await client.request<EventWithGuests>(EVENT_ATTENDEES, { id: found.id });
  const { me, event, today } = data;
  const colleagues = event.attendees
    .filter(({ person }) => person.company.name === me.company.name && person.id !== me.id)
    .map(({ person, speaking }) => ({ name: person.name, title: person.title, speaking }));
  return { status: 'ok' as const, event: describeEvent(event, today), colleagues };
}

/** Who should I meet there? Only people from other companies: I already know my colleagues. */
export async function suggestPeople(client: PeopleClient, input: { event: string }) {
  const found = await whichEvent(client, input.event);
  if ('status' in found) return found;

  const { data } = await client.request<EventWithGuests>(EVENT_ATTENDEES, { id: found.id });
  const { me, event, today } = data;
  const others = event.attendees.filter(({ person }) => person.company.name !== me.company.name);
  const people = rankPeople(me, others).map(({ candidate, reasons }) => ({
    name: candidate.person.name,
    title: candidate.person.title,
    company: candidate.person.company.name,
    speaking: candidate.speaking,
    reasons,
  }));
  return { status: 'ok' as const, event: describeEvent(event, today), people };
}

/** What is this person going to, and what have they been to? */
export async function getSchedule(client: PeopleClient, input: { person: string }) {
  const found = await whichPerson(client, input.person);
  if ('status' in found) return found;

  const { data } = await client.request<{ today: string; person: { name: string; events: ApiVisit[] | null } }>(
    PERSON_SCHEDULE,
    { id: found.id },
  );
  const { person, today } = data;
  if (!person.events) return { status: 'private' as const, person: person.name };
  return { status: 'ok' as const, person: person.name, ...splitByDate(person.events, today) };
}

/** Which events are we both going to, and which did we both go to? */
export async function findSharedEvents(client: PeopleClient, input: { person: string }) {
  const found = await whichPerson(client, input.person);
  if ('status' in found) return found;

  const { data } = await client.request<{
    today: string;
    me: { events: { event: { name: string } }[] };
    person: { name: string; events: ApiVisit[] | null };
  }>(SHARED_SCHEDULES, { id: found.id });
  const { me, person, today } = data;
  if (!person.events) return { status: 'private' as const, person: person.name };

  const mine = me.events.map(({ event }) => event.name);
  const shared = person.events.filter(({ event }) => mine.includes(event.name));
  // Here "speaking" is about the other person, so say whose it is.
  const { upcoming, past } = splitByDate(shared, today);
  const label = ({ speaking, ...event }: (typeof upcoming)[number]) => ({ ...event, theyAreSpeaking: speaking });
  return { status: 'ok' as const, person: person.name, upcoming: upcoming.map(label), past: past.map(label) };
}

/** What else is like this event? Events still to come that share at least two topics with it. */
export async function findSimilarEvents(client: PeopleClient, input: { event: string }) {
  const found = await whichEvent(client, input.event);
  if ('status' in found) return found;

  const { data } = await client.request<{
    today: string;
    events: (ApiEvent & { id: string; topics: string[] })[];
  }>(EVENT_TOPICS);
  const target = data.events.find((event) => event.id === found.id)!;
  const events = data.events
    .filter((event) => event.id !== target.id)
    .map((event) => ({
      ...describeEvent(event, data.today),
      sharedTopics: target.topics.filter((topic) => event.topics.includes(topic)),
    }))
    .filter((event) => !event.alreadyHappened && event.sharedTopics.length >= 2)
    .sort((a, b) => b.sharedTopics.length - a.sharedTopics.length || a.startsOn.localeCompare(b.startsOn))
    .slice(0, 3);
  return { status: 'ok' as const, event: describeEvent(target, data.today), events };
}

export type LookupResult = Awaited<
  ReturnType<
    | typeof getEvent
    | typeof findColleagues
    | typeof suggestPeople
    | typeof getSchedule
    | typeof findSharedEvents
    | typeof findSimilarEvents
  >
>;
