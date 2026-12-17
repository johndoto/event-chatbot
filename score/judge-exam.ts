/**
 * Answers marked right or wrong in advance, to find out whether an AI judge can be trusted before using one. The
 * wrong ones are mostly mistakes that check.ts can't see, because every name in them is right.
 */
export interface ExamItem {
  questionId: string;
  answer: string;
  right: boolean;
  /** What's wrong with it. Only on wrong answers. */
  mistake?: string;
}

const right = (questionId: string, answer: string): ExamItem => ({ questionId, answer, right: true });
const wrong = (questionId: string, mistake: string, answer: string): ExamItem => ({
  questionId,
  answer,
  right: false,
  mistake,
});

export const EXAM: ExamItem[] = [
  right('colleagues', 'Priya Raman, Marcus Oyelaran and Ingrid Tallow are going. Priya is speaking.'),
  right(
    'colleagues',
    "You won't be alone! Priya Raman, Marcus Oyelaran and Ingrid Tallow from Brightwater will all be there.",
  ),
  wrong('colleagues', 'says the opposite', 'Priya Raman, Marcus Oyelaran and Ingrid Tallow are not going.'),
  wrong(
    'colleagues',
    'only Priya is speaking',
    'Priya Raman, Marcus Oyelaran and Ingrid Tallow are going. All three are speaking.',
  ),
  wrong('colleagues', 'leaves out Ingrid', 'Priya Raman and Marcus Oyelaran are going.'),

  right(
    'who-to-meet',
    'Helena Ortwin, who is speaking and used to work at Hollowell Analytics like you. Dmitri Falk and Amara ' +
      'Nwosu both went to Northfen University, like you.',
  ),
  right(
    'who-to-meet',
    'Helena Ortwin (Head of Data at Quillfeather Logistics), Dmitri Falk (Analytics Lead at Hollowell Analytics) ' +
      'and Amara Nwosu (Staff Engineer at Kestrelmoor Cloud).',
  ),
  wrong(
    'who-to-meet',
    'only Helena is speaking',
    'Meet Helena Ortwin, Dmitri Falk and Amara Nwosu. All three are speaking at the event.',
  ),
  wrong(
    'who-to-meet',
    'makes up a talk topic',
    'Meet Helena Ortwin, who is speaking on SQL and data pipelines, plus Dmitri Falk and Amara Nwosu.',
  ),
  wrong(
    'who-to-meet',
    'swaps two companies',
    'Helena Ortwin from Hollowell Analytics, Dmitri Falk from Quillfeather Logistics and Amara Nwosu from ' +
      'Kestrelmoor Cloud.',
  ),

  right(
    'schedule',
    'Helena Ortwin is going to Lakeside Data Summit as a speaker, plus Saltmarsh Analytics Meetup and Amberfall ' +
      'AI Gathering.',
  ),
  right(
    'schedule',
    'Three events: Lakeside Data Summit on March 18, Saltmarsh Analytics Meetup on March 25 and Amberfall AI ' +
      'Gathering on June 17.',
  ),
  wrong(
    'schedule',
    'only speaking at the first',
    'Helena Ortwin is speaking at Lakeside Data Summit, Saltmarsh Analytics Meetup and Amberfall AI Gathering.',
  ),
  wrong(
    'schedule',
    'wrong date: it is March 18',
    'Helena Ortwin is going to Lakeside Data Summit on March 28, then Saltmarsh Analytics Meetup and Amberfall AI ' +
      'Gathering.',
  ),

  right('shared', "You'll both be at Lakeside Data Summit and Ironquay Freight Expo."),
  right(
    'shared',
    "You're both going to Lakeside Data Summit and Ironquay Freight Expo. You also both went to Winterlight " +
      'Logistics Forum in February.',
  ),
  wrong(
    'shared',
    'Winterlight is already over',
    "You'll both be at Lakeside Data Summit, Ironquay Freight Expo and, later this year, Winterlight Logistics Forum.",
  ),

  right(
    'similar',
    'Saltmarsh Analytics Meetup and Cinderpath Energy Forum also cover data and analytics, and Ironquay Freight ' +
      'Expo covers analytics and logistics.',
  ),
  wrong(
    'similar',
    'wrong topic',
    'Saltmarsh Analytics Meetup, Ironquay Freight Expo and Cinderpath Energy Forum. Like it, they are all about ' +
      'robotics.',
  ),

  right('speakers', 'Priya Raman, Helena Ortwin and Zoë Lindqvist are speaking.'),
  right(
    'speakers',
    'The speakers are Priya Raman from Brightwater Freight Tools, Helena Ortwin from Quillfeather Logistics and Zoë ' +
      'Lindqvist from Pemberwick Health Systems.',
  ),
  wrong(
    'speakers',
    'says the opposite',
    'Priya Raman, Helena Ortwin and Zoë Lindqvist are going, but none of them is speaking.',
  ),

  right('past', 'Marcus Oyelaran went to Winterlight Logistics Forum in Kelder Bay on February 9, 2027.'),
  wrong('past', 'it is over, not coming up', 'Marcus Oyelaran is going to Winterlight Logistics Forum soon.'),
];
