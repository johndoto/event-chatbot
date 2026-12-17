/** The parts of a person that decide whether two people have something in common. */
export interface Background {
  name: string;
  senior: boolean;
  company: { name: string; industry: string };
  pastCompanies: { name: string }[];
  skills: string[];
  school: string;
}

export interface Candidate {
  speaking: boolean;
  person: Background;
}

export interface Ranked<T> {
  candidate: T;
  score: number;
  reasons: string[];
}

/** "a", "a and b", "a, b and c" */
const inWords = new Intl.ListFormat('en-GB', { type: 'conjunction' });

/**
 * Who should I meet? People score points for what they share with me, then a bonus for being
 * important. Sharing comes first: a famous speaker I have nothing in common with isn't suggested.
 *
 * The points are plain numbers on purpose. Anyone can check why a person came first, which a
 * model's own opinion wouldn't allow.
 */
export function rankPeople<T extends Candidate>(me: Background, candidates: T[]): Ranked<T>[] {
  return candidates
    .map((candidate) => score(me, candidate))
    .filter((ranked) => ranked !== null)
    .sort((a, b) => b.score - a.score || a.candidate.person.name.localeCompare(b.candidate.person.name))
    .slice(0, 3);
}

function score<T extends Candidate>(me: Background, candidate: T): Ranked<T> | null {
  const { person, speaking } = candidate;
  const reasons: string[] = [];
  let shared = 0;

  const myPast = me.pastCompanies.map((company) => company.name);
  const theirPast = person.pastCompanies.find((company) => myPast.includes(company.name));
  if (myPast.includes(person.company.name)) {
    shared += 3;
    reasons.push(`works at ${person.company.name}, where you used to work`);
  } else if (theirPast) {
    shared += 3;
    reasons.push(`used to work at ${theirPast.name}, like you`);
  }

  if (person.school === me.school) {
    shared += 2;
    reasons.push(`went to ${me.school}, like you`);
  }

  const skills = person.skills.filter((skill) => me.skills.includes(skill));
  if (skills.length > 0) {
    shared += Math.min(skills.length, 3);
    reasons.push(`shares your skills in ${inWords.format(skills)}`);
  }

  if (person.company.industry === me.company.industry) {
    shared += 1;
    reasons.push(`also works in ${me.company.industry}`);
  }

  if (shared < 2) return null;

  let important = 0;
  if (speaking) {
    important += 2;
    reasons.push('is speaking at the event');
  }
  if (person.senior) {
    important += 1;
    reasons.push('has a senior role');
  }
  return { candidate, score: shared + important, reasons };
}
