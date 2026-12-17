import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { chromium } from 'playwright';
import type { Step } from '../chatbot/chatbot.ts';
import { createOllama, DEFAULT_MODEL } from '../chatbot/model.ts';
import { createPeopleClient } from '../chatbot/people-client.ts';
import { createChatServer } from '../chatbot/server.ts';
import { createPeopleApi } from '../people-api/server.ts';
import { CLIPS, speedFor } from './clips.ts';

/**
 * Records the clips in docs/: types real questions into the real chat page and films the answers.
 * Needs Ollama, ffmpeg and `npm run setup:record`. Nothing is edited except the playing speed.
 */

const SIZE = { width: 1280, height: 800 };
const MAX_BYTES = 3 * 1024 * 1024;

/** Starts a server on any free port and returns its address. */
async function listen(server: Server): Promise<string> {
  await new Promise<void>((ready) => server.listen(0, '127.0.0.1', ready));
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

const api = createServer(createPeopleApi({ logging: false }));
const apiUrl = `${await listen(api)}/graphql`;
const askModel = createOllama({ model: DEFAULT_MODEL });
const chat = createChatServer({ askModel, createClient: () => createPeopleClient({ url: apiUrl }) });
const chatUrl = await listen(chat);

console.log('Loading the model...');
await askModel([{ role: 'user', content: 'hi' }], []);

rmSync('recordings', { recursive: true, force: true });
mkdirSync('recordings');
const browser = await chromium.launch();
const summary: { name: string; seconds: number; speed: number }[] = [];

for (const { name, questions, newChatEachTime } of CLIPS) {
  console.log(`\n${name}`);
  const context = await browser.newContext({ viewport: SIZE, recordVideo: { dir: 'recordings', size: SIZE } });
  const page = await context.newPage();
  let lookups: Step[] = [];
  page.on('response', async (response) => {
    if (!response.url().endsWith('/api/ask')) return;
    lookups = (await response.json()).steps ?? [];
  });
  await page.goto(chatUrl);
  await page.waitForTimeout(800);

  for (const [index, question] of questions.entries()) {
    if (newChatEachTime && index > 0) await page.reload();
    await page.getByLabel('Your question').pressSequentially(question, { delay: 25 });
    await page.keyboard.press('Enter');
    const answer = page.locator('.bot[data-done]').nth(newChatEachTime ? 0 : index);
    await answer.waitFor({ timeout: 120_000 });
    const tools = lookups.map((step) => step.tool).join(', ') || 'nothing';
    console.log(`  Q: ${question}\n  Looked up: ${tools}\n  A: ${await answer.textContent()}`);
    if (newChatEachTime && lookups.length === 0) throw new Error('This answer came without a lookup');
    await page.waitForTimeout(2500); // time to read
  }

  await context.close(); // finishes the video file
  const raw = await page.video()!.path();
  const probe = ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', raw];
  const length = Number(execFileSync('ffprobe', probe, { encoding: 'utf8' }));
  const speed = speedFor(length);

  const clip = `docs/${name}.mp4`;
  const look = ['-vf', `setpts=PTS/${speed},fps=30,format=yuv420p`, '-c:v', 'libx264', '-crf', '24'];
  ffmpeg('-i', raw, ...look, '-an', '-movflags', '+faststart', clip);
  ffmpeg('-sseof', '-0.3', '-i', clip, '-frames:v', '1', '-update', '1', `docs/${name}.png`);

  const { size } = statSync(clip);
  if (size > MAX_BYTES) throw new Error(`${clip} is ${size} bytes, over the 3 MB limit`);
  const seconds = Math.round(length / speed);
  summary.push({ name, seconds, speed });
  console.log(`  ${clip}: ${seconds}s at ${speed}x, ${Math.round(size / 1024)} KB`);
}

writeFileSync('docs/clips.json', `${JSON.stringify(summary, null, 2)}\n`);
await browser.close();
api.close();
chat.close();

function ffmpeg(...args: string[]) {
  execFileSync('ffmpeg', ['-y', '-v', 'error', ...args], { stdio: 'inherit' });
}
