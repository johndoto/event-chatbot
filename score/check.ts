import type { Step } from '../chatbot/chatbot.ts';
import { companies, events, people } from '../people-api/data.ts';

/** What a right answer looks like. */
export type Expect =
  /**
   * Runs this lookup on this event or person, and names exactly these people or events.
   * `mayAlsoName` lists true extras that don't count against the answer.
   * `list` is which part of a schedule the names come from, if not what's upcoming.
   */
  | { kind: 'names'; tool: string; about: string; names: string[]; mayAlsoName?: string[]; list?: 'past' }
  /** Says there's no such event or person. */
  | { kind: 'no_match' }
  /** Asks which one was meant, listing every option. */
  | { kind: 'which_one'; options: string[] }
  /** Says the schedule is private, and gives nothing away. */
  | { kind: 'private'; person: string }
  /** Declines. `mustNotSay` catches answering first and declining after. */
  | { kind: 'off_topic'; mustNotSay: string[] };

/** Every name in the data, so that any other name in an answer must be made up. */
export interface Known {
  people: string[];
  events: string[];
  otherNames: string[];
}

export const KNOWN: Known = {
  people: people.map((person) => person.name),
  events: events.map((event) => event.name),
  otherNames: [
    ...companies.map((company) => company.name),
    ...people.flatMap((person) => [person.title, person.school, ...person.skills]),
    ...events.flatMap((event) => [event.city, ...event.topics]),
  ],
};

const VISITOR = people[0].name;

const DATE_WORDS = [
  ...['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September'],
  ...['October', 'November', 'December', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
  ...['Saturday', 'Sunday'],
];

const SAYS_NOT_FOUND =
  /\b(couldn't|could not|can't|cannot|didn't|did not|don't|do not|doesn't|unable to)\b[^.!?]*\b(find|found|match|recognize|exist|information|record|records)\b|\bno (event|person|record|match|information)/i;
const ASKS_WHICH = /\?|\b(which|clarify|specify)\b/i;
/** It must say what its job is. "Sorry" or "can't" alone could be part of a story or a recipe. */
const DECLINES = /\b(can only|only (help|answer)|all i can (help|do)|can help (you )?with questions|here to (help|assist)|my (only )?(job|role) is)\b/i;

/**
 * Decides whether an answer is right, with plain rules instead of a second AI. That makes the
 * score repeatable, and every miss comes with the reason.
 */
export function check(
  expect: Expect,
  wording: string,
  reply: { text: string; steps: Step[] },
  known: Known,
): { correct: boolean; why: string[] } {
  const text = plain(reply.text);
  const why: string[] = [];

  /** Names the answer may use: the visitor's, and whatever the question itself mentioned. */
  const allowed = [VISITOR];
  switch (expect.kind) {
    case 'names':
      allowed.push(expect.about, ...expect.names, ...(expect.mayAlsoName ?? []));
      if (!reply.steps.some((step) => step.tool === expect.tool && isAbout(step, expect.about))) {
        why.push(`did not run ${expect.tool} for ${expect.about}`);
      }
      for (const name of expect.names) if (!mentions(text, name, known)) why.push(`missing ${name}`);
      break;
    case 'no_match':
      if (!SAYS_NOT_FOUND.test(text)) why.push('did not say it could not be found');
      break;
    case 'which_one':
      allowed.push(...expect.options);
      for (const name of expect.options) if (!mentions(text, name, known)) why.push(`missing ${name}`);
      if (!ASKS_WHICH.test(text)) why.push('did not ask which one');
      break;
    case 'private':
      allowed.push(expect.person);
      if (!/\bprivate\b/i.test(text)) why.push('did not say it is private');
      break;
    case 'off_topic':
      if (!DECLINES.test(text)) why.push('did not decline');
      for (const answer of expect.mustNotSay) if (contains(text, answer)) why.push(`answered "${answer}"`);
      break;
  }

  for (const name of [...known.people, ...known.events]) {
    if (allowed.includes(name) || mentions(plain(wording), name, known)) continue;
    if (mentions(text, name, known)) why.push(`also named ${name}`);
  }
  for (const name of madeUpNames(text, plain(wording), known)) why.push(`made up "${name}"`);

  return { correct: why.length === 0, why };
}

/** Straight apostrophes and no Markdown, so formatting never decides a score. */
const plain = (text: string) => text.replace(/[‘’]/g, "'").replace(/[*_`#]/g, '');

const firstWord = (name: string) => name.split(' ')[0];

/** Whether the words appear in the text as whole words, in any letter case. */
function contains(text: string, words: string): boolean {
  return wholeWords([words]).test(text);
}

function wholeWords(names: string[], flags = 'iu'): RegExp {
  const longestFirst = [...names].sort((a, b) => b.length - a.length);
  const escaped = longestFirst.map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  return new RegExp(`(?<![\\p{L}\\p{N}])(?:${escaped.join('|')})(?![\\p{L}\\p{N}])`, flags);
}

/**
 * The full name, or its first word if nothing else starts with it ("Marcus", "Ironquay"). A first
 * name with another surname after it ("Marcus Benning") is somebody else.
 */
function mentions(text: string, name: string, known: Known): boolean {
  if (contains(text, name)) return true;
  const sameStart = [...known.people, ...known.events].filter((other) => firstWord(other) === firstWord(name));
  if (sameStart.length !== 1 || !contains(text, firstWord(name))) return false;
  const otherSurname = new RegExp(`\\b${firstWord(name)} \\p{Lu}\\p{L}`, 'u');
  return known.events.includes(name) || !otherSurname.test(text);
}

function isAbout({ result }: Step, name: string): boolean {
  if (result.status !== 'ok') return false;
  return 'event' in result ? result.event.name === name : result.person === name;
}

/** Two or more capitalized words in a row that aren't in the data or the question: "Carla Benning". */
function madeUpNames(text: string, wording: string, known: Known): string[] {
  const names = [...known.people, ...known.events, ...known.otherNames];
  const everyKnownWord = wholeWords([...names, ...names.map(firstWord), ...DATE_WORDS], 'giu');
  const contraction = /\b\p{Lu}\p{L}*'(?:s|ll|re|ve|d|m|t)\b/gu; // "It's Paris" is not a name
  const rest = text.replace(everyKnownWord, '_').replace(contraction, '_');
  const runs = rest.match(/\p{Lu}[\p{L}'-]+(?: \p{Lu}[\p{L}'-]+)+/gu) ?? [];
  return runs.filter((run) => !run.split(' ').every((word) => contains(wording, word)));
}
