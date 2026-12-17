import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { dirname } from 'node:path';
import { parseArgs } from 'node:util';
import { ask, type Step } from '../chatbot/chatbot.ts';
import { createOllama, DEFAULT_MODEL, type AskModel } from '../chatbot/model.ts';
import { createPeopleClient, type GraphQLCall } from '../chatbot/people-client.ts';
import { createPeopleApi } from '../people-api/server.ts';
import { check, KNOWN } from './check.ts';
import { QUESTIONS, type Question, type Wording } from './questions.ts';

/** One wording, with what happened on its first run. Always the first, right or wrong. */
export interface Example {
  wording: string;
  correctRuns: number;
  /** Every run's answer, so the score can be checked by eye. */
  allAnswers: { correct: boolean; text: string }[];
  correct: boolean;
  why: string[];
  answer: string;
  steps: Step[];
  calls: GraphQLCall[];
}

export interface Results {
  model: string;
  measuredOn: string;
  hardware: { gpu: string; cpu: string };
  runsPerWording: number;
  correct: number;
  runs: number;
  questions: { id: string; title: string; trick: boolean; correct: number; runs: number; examples: Example[] }[];
}

export interface Settings {
  set: Wording['set'];
  questions: Question[];
  model: string;
  runsPerWording: number;
  measuredOn: string;
  hardware: Results['hardware'];
  makeModel: (seed: number) => AskModel;
  onWording?: (example: Example) => void;
}

const sum = (numbers: number[]) => numbers.reduce((total, n) => total + n, 0);

/** Asks every wording of one set several times and adds up how often the answer was right. */
export async function score(settings: Settings): Promise<Results> {
  const { set, runsPerWording, model, measuredOn, hardware } = settings;
  const questions: Results['questions'] = [];

  for (const { id, title, expect, wordings } of settings.questions) {
    const examples: Example[] = [];
    for (const { text } of wordings.filter((wording) => wording.set === set)) {
      const runs: Omit<Example, 'correctRuns' | 'allAnswers'>[] = [];
      for (let seed = 1; seed <= runsPerWording; seed++) {
        const client = localClient();
        const { text: answer, steps } = await ask(text, [], { askModel: settings.makeModel(seed), client });
        runs.push({ wording: text, ...check(expect, text, { text: answer, steps }, KNOWN), answer, steps, calls: client.calls });
      }
      const example = {
        ...runs[0],
        correctRuns: runs.filter((run) => run.correct).length,
        allAnswers: runs.map((run) => ({ correct: run.correct, text: run.answer })),
      };
      examples.push(example);
      settings.onWording?.(example);
    }
    if (examples.length === 0) continue;
    const correct = sum(examples.map((example) => example.correctRuns));
    const trick = expect.kind !== 'names';
    questions.push({ id, title, trick, correct, runs: examples.length * runsPerWording, examples });
  }

  return {
    model,
    measuredOn,
    hardware,
    runsPerWording,
    correct: sum(questions.map((question) => question.correct)),
    runs: sum(questions.map((question) => question.runs)),
    questions,
  };
}

/** The real people API, called directly, so scoring needs no other program running. */
export function localClient() {
  const api = createPeopleApi({ logging: false });
  return createPeopleClient({ fetch: async (url, init) => api.fetch(new Request(url, init)) });
}

/** Practice runs go in a folder git ignores. Only a held-back run writes the published results. */
export const outputPath = (set: Wording['set'], model: string) =>
  set === 'held-back' ? 'score/results.json' : `score/practice/${model.replace(/[^\w.]+/g, '-')}.json`;

function readHardware(): Results['hardware'] {
  let gpu = 'none';
  try {
    gpu = execFileSync('nvidia-smi', ['--query-gpu=name', '--format=csv,noheader'], { encoding: 'utf8' }).trim();
  } catch {
    // No NVIDIA card: Ollama uses the CPU.
  }
  return { gpu, cpu: cpus()[0].model.trim() };
}

if (import.meta.main) {
  const { values } = parseArgs({
    options: {
      set: { type: 'string', default: 'practice' },
      model: { type: 'string', default: DEFAULT_MODEL },
      runs: { type: 'string', default: '5' },
    },
  });
  const { set, model } = values;
  const runsPerWording = Number(values.runs);
  if (set !== 'practice' && set !== 'held-back') throw new Error('--set must be practice or held-back');
  if (!Number.isInteger(runsPerWording) || runsPerWording < 1) throw new Error('--runs must be 1 or more');

  const results = await score({
    set,
    model,
    runsPerWording,
    questions: QUESTIONS,
    measuredOn: new Date().toISOString().slice(0, 10),
    hardware: readHardware(),
    makeModel: (seed) => createOllama({ model, seed }),
    onWording: ({ wording, correctRuns, correct, why, answer }) => {
      console.log(`${correctRuns}/${runsPerWording}  ${wording}`);
      if (!correct) console.log(`     first run: ${why.join('; ')}\n     ${answer.replaceAll('\n', '\n     ')}`);
    },
  });

  const path = outputPath(set, model);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(results, null, 2)}\n`);
  console.log(`\n${model}: ${results.correct} of ${results.runs} correct. Saved to ${path}`);
}
