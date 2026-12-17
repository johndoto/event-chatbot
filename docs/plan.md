# Event Chatbot Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A local chatbot that answers questions about people and events from a GraphQL API, with a measured reliability score.

**Architecture:** Two local servers. The people API (GraphQL Yoga) serves made-up data and enforces private schedules. The chatbot sends a question and five lookups to a local model, runs the lookup the model asks for against the API, and lets the model word the answer.

**Tech Stack:** Node 26 (runs TypeScript directly), npm, GraphQL Yoga, DataLoader, Ollama, `node:test`, Playwright and ffmpeg for recordings.

**Spec:** `docs/design.md`

The website page is a separate plan in the website repo, written after this repo is merged and renamed.

## Global Constraints

- Work in the `event-chatbot/` branch folder. Never commit to `main`. The owner merges.
- Every person, company and event is invented. No emails, phone numbers or real people anywhere.
- Runtime packages are only those already here: `graphql`, `graphql-yoga`, `@graphql-tools/schema`, `@graphql-tools/utils`, `dataloader`. Dev packages: `typescript`, `@types/node`, `concurrently`, `playwright`.
- Run tools through `package.json` scripts, never `npx`.
- Both servers listen on `127.0.0.1` only: people API on 4000, chat on 4100. Ollama is at `http://localhost:11434`.
- `chatbot/` never imports from `people-api/`, except in tests. It talks to the API over HTTP.
- The model never writes GraphQL. At most 5 rounds of lookups per question.
- TypeScript stays erasable (no enums, no parameter properties) and imports use `.ts` extensions.
- Files are short and plainly named: the owner reads all of them. Comments say why, not what.
- `score/results.json` and the clips are only ever written by scripts.
- Commit messages end with a blank line and `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. A follow-up such as "the one at Hollowell" after the bot asks "which Priya?": it remembers the question and answers it. (Task 5, Task 6)
2. An event that has already happened: the bot says so instead of talking as if it's coming up. (Task 4)
3. Names typed with curly apostrophes, accents or neither: "O’Dell" and "Zoe" find "O'Dell" and "Zoë". (Task 3)
4. The model or API stops mid-conversation: a clear message, and the next question still works. (Task 6)
5. The model returns an empty reply: the bot says it couldn't work it out, not a blank bubble. (Task 5)

## The fixed cast

Tests and questions rely on these. The rest of the data is the builder's.

| What | Value |
|---|---|
| Today | `2027-03-01` |
| Visitor | Jordan Vale, `p1`, Senior Software Engineer at Brightwater Freight Tools (logistics). Past: Hollowell Analytics. School: Northfen University. Skills: TypeScript, SQL, React, data pipelines. Token `jordan-token` |
| Main event | Lakeside Data Summit, 2027-03-18. Jordan is going |
| Colleagues going to it | Priya Raman (speaking), Marcus Oyelaran, Ingrid Tallow (private schedule, visible because she's a colleague) |
| Who to meet there, in order | Helena Ortwin, Dmitri Falk, Amara Nwosu |
| Similar event name | Lakeside Design Week |
| Same first name | Priya Raman (Brightwater), Priya Castell (Hollowell Analytics) |
| No colleagues going | Copperline Dev Days |
| Already happened | Winterlight Logistics Forum, 2027-02-09 |
| Private, not a colleague | Tobias Wrenfield. Attends Lakeside Data Summit, so a leak would show |
| Awkward names | Zoë Lindqvist, Fergus O'Dell |

No first name is also an ordinary English word (no Grace, Will or Mark), so the checker can trust a name it sees.

---

### Task 1: One package, with the made-up data

**Files:**
- Delete: `frontend/`, `server/`, `docs/*.png`, `package-lock.json` (regenerated)
- Create: `people-api/data.ts`, `people-api/store.ts`, `tsconfig.json`
- Modify: `package.json`, `.gitignore` (add `recordings/`, `score/practice/`)
- Test: `people-api/data.test.ts`

**Interfaces:**
- Produces, from `data.ts`: `TODAY: string`, `companies`, `people`, `events`, `attendance`, and
  ```ts
  interface Company { id: string; name: string; industry: string }
  interface Person { id: string; name: string; title: string; senior: boolean; companyId: string;
    pastCompanyIds: string[]; skills: string[]; school: string; schedulePrivate: boolean }
  interface EventRecord { id: string; name: string; topics: string[]; city: string; startsOn: string }
  interface Attendance { eventId: string; personId: string; speaking: boolean }
  ```
- Produces, from `store.ts`: `createStore(): Store` with a `calls: number` counter and async methods `listPeople()`, `listEvents()`, `getPeople(ids)`, `getEvents(ids)`, `getCompanies(ids)`, `attendanceByEvents(ids)`, `attendanceByPeople(ids)`. Each call adds 1 to `calls`. It stands in for a database.
- Scripts: `api`, `chat`, `dev` (both, through `concurrently`), `test` (`node --test "{people-api,chatbot,score}/**/*.test.ts"`), `typecheck`, `score`, `record`.

- [ ] **Step 1:** Tag the old version locally: `git tag graphql-showcase-v1 ebf3992`. It's pushed in Task 10.
- [ ] **Step 2:** Delete the old code and write `package.json` (name `event-chatbot`, `"type": "module"`, no workspaces, existing versions kept) and `tsconfig.json` (the old server's settings, covering all folders). Run `npm install`.
- [ ] **Step 3: Write the failing data tests**
  - `has about 60 people, 12 companies and 15 events`: people 55–65, companies 12, events 15.
  - `every id points at something, and ids and full names are unique`.
  - `has the fixed cast`: each row of the table above, including privacy flags, companies and who attends.
  - `Winterlight Logistics Forum is before TODAY, and at least 10 events are after it`.
  - `no text looks like an email or a phone number`.
- [ ] **Step 4:** Run `npm test`. Expected: FAIL, `data.ts` not found.
- [ ] **Step 5:** Write `data.ts` and `store.ts`. Search the web for each company and event name, and replace any that belongs to a real organization or event (if a fixed-cast name does, change it here and in the table).
- [ ] **Step 6:** Run `npm test` and `npm run typecheck`. Expected: PASS.
- [ ] **Step 7:** Commit: `feat: replace the HR example with made-up people and events`.

### Task 2: The people API

**Files:**
- Create: `people-api/schema.graphql`, `auth.ts`, `privacy.ts`, `loaders.ts`, `resolvers.ts`, `server.ts` (all in `people-api/`)
- Test: `people-api/server.test.ts`

Adapt the old files from the tag: `git show graphql-showcase-v1:server/src/<file>`.

**Interfaces:**
- Consumes: Task 1's types and `createStore`.
- Produces: `createPeopleApi(options?: { batching?: boolean; logging?: boolean })`, a Yoga server whose `.fetch(url, init)` tests can call. Every response carries `extensions.dataCalls: number`. Running `server.ts` directly serves it on port 4000.
- Produces: `canSeeSchedule(viewer: Person | null, person: Person): boolean`, true when the schedule isn't private or both have the same `companyId`.
- Schema:
  ```graphql
  directive @private on FIELD_DEFINITION
  type Query { today: String! me: Person people: [Person!]! person(id: ID!): Person events: [Event!]! event(id: ID!): Event }
  type Person { id: ID! name: String! title: String! senior: Boolean! company: Company! pastCompanies: [Company!]!
    skills: [String!]! school: String! events: [Event!] @private }
  type Event { id: ID! name: String! topics: [String!]! city: String! startsOn: String! attendees: [Attendance!]! }
  type Attendance { speaking: Boolean! person: Person! }
  type Company { id: ID! name: String! industry: String! }
  ```
- A hidden schedule gives `events: null` and an error with `extensions.code: "PRIVATE"` and the message `"<name> keeps their schedule private."`

- [ ] **Step 1: Write the failing tests** (real queries through `.fetch`, as the old tests did)
  - `one query gets an event, its attendees and their backgrounds`: the design doc's `EventAttendees` query with Jordan's token returns no errors and includes Helena Ortwin's past companies.
  - `the token decides who "me" is`: Jordan with the token; `null` with none or an unknown one.
  - `a private schedule is refused and the rest of the query still works`: Tobias's `name` comes back, `events` is null, code `PRIVATE`.
  - `a private schedule is left out of the guest list`: Tobias isn't in Lakeside Data Summit's attendees for Jordan, or for an anonymous caller.
  - `a colleague can see a private schedule`: for Jordan, Ingrid Tallow's `events` is a list and she's on the guest list. Anonymous callers get neither.
  - `there's no way round through nesting`: `events { attendees { person { name events { name } } } }` as Jordan never contains "Tobias Wrenfield".
  - `batching turns a data call per person into one per level`: for `EventAttendees`, `dataCalls` with batching equals an exact pinned number of at most 5; without batching it's larger and pinned; `data` is identical.
- [ ] **Step 2:** Run `npm test`. Expected: the new tests FAIL.
- [ ] **Step 3:** Implement. `privacy.ts` wraps `@private` fields with `mapSchema`, as `auth-directive.ts` did. The `attendees` resolver filters with `canSeeSchedule`. GraphiQL opens with the `EventAttendees` query and Jordan's token filled in.
- [ ] **Step 4:** Run `npm test` and `npm run typecheck`. Expected: PASS. Run `npm run api`, open `http://localhost:4000/graphql`, run the default query, then stop it.
- [ ] **Step 5:** Commit: `feat: people API with private schedules and batched loading`.

### Task 3: The API client and name matching

**Files:**
- Create: `chatbot/people-client.ts`, `chatbot/match.ts`
- Test: `chatbot/people-client.test.ts`, `chatbot/match.test.ts`

**Interfaces:**
- Produces, from `people-client.ts`:
  ```ts
  interface GraphQLCall { query: string; variables: Record<string, unknown>; response: unknown }
  interface PeopleClient {
    calls: GraphQLCall[];  // everything sent, for the score results and the chat page
    request<T>(query: string, variables?: Record<string, unknown>): Promise<{ data: T; errorCodes: string[] }>;
  }
  function createPeopleClient(options?: { url?: string; token?: string; fetch?: typeof fetch }): PeopleClient
  class PeopleApiDown extends Error {}  // message tells the user to run `npm run api`
  ```
  and the fixed queries `EVENT_NAMES`, `PEOPLE_NAMES`, `EVENT_ATTENDEES`, `PERSON_SCHEDULE`, `EVENT_TOPICS`, `ME`.
- Produces, from `match.ts`:
  ```ts
  type Match<T> = { status: 'match'; item: T } | { status: 'none' } | { status: 'many'; items: T[] }
  function matchName<T extends { name: string }>(typed: string, items: T[]): Match<T>
  ```

- [ ] **Step 1: Write the failing matching tests**, against the real names
  - Exact, any case: `"lakeside data summit"` → match.
  - Part of a name: `"lakeside data"` → match. `"lakeside"` → many (Data Summit, Design Week).
  - Typos: `"lakside data sumit"` → match. `"Marcus Oyelarn"` → match.
  - `"priya"` → many (Raman, Castell). `"priya raman"` → match.
  - `"O’Dell"`, `"odell"` → Fergus O'Dell. `"zoe"` → Zoë Lindqvist.
  - `"the Lakeside Data Summit 2027"` → match ("the" and four-digit years are ignored).
  - `"Moonbase Expo"`, `""`, `"the"` → none.
- [ ] **Step 2: Write the failing client tests**
  - `every fixed query is valid against the real schema` (run each through `createPeopleApi().fetch`, no errors).
  - `records each call with its response`.
  - `reports PRIVATE in errorCodes without throwing`.
  - `a refused connection becomes PeopleApiDown`.
- [ ] **Step 3:** Run `npm test`. Expected: the new tests FAIL.
- [ ] **Step 4:** Implement both. Matching: lowercase, strip accents and punctuation, split into words, then take the first stage with any hit: (1) same full name, (2) every typed word is in the name, (3) every typed word is within a small edit distance of a word in the name: 1 for words of 4–7 letters, 2 for 8 or more, 0 for shorter.
- [ ] **Step 5:** Run `npm test`. Expected: PASS. Commit: `feat: people API client and forgiving name matching`.

### Task 4: The five lookups

**Files:**
- Create: `chatbot/lookups.ts`, `chatbot/rank.ts`
- Test: `chatbot/lookups.test.ts`, `chatbot/rank.test.ts`

**Interfaces:**
- Consumes: `PeopleClient`, the queries, `matchName`.
- Produces, from `rank.ts`:
  ```ts
  interface Background { name: string; senior: boolean; company: { name: string; industry: string };
    pastCompanies: { name: string }[]; skills: string[]; school: string }
  function rankPeople(me: Background, candidates: { speaking: boolean; person: Background }[]):
    { name: string; score: number; reasons: string[] }[]  // best three
  ```
- Produces, from `lookups.ts`, each `(client: PeopleClient, input) => Promise<LookupResult>`:
  ```ts
  type Problem =
    | { status: 'no_match'; kind: 'event' | 'person'; asked: string }
    | { status: 'more_than_one'; kind: 'event' | 'person'; asked: string; options: string[] }
    | { status: 'private'; person: string }
  type EventInfo = { name: string; startsOn: string; city: string; alreadyHappened: boolean }
  findColleagues({ event })    → { status: 'ok'; event: EventInfo; colleagues: { name; title; speaking }[] } | Problem
  suggestPeople({ event })     → { status: 'ok'; event: EventInfo; people: { name; title; company; reasons }[] } | Problem
  getSchedule({ person })      → { status: 'ok'; person: string; events: EventInfo[] } | Problem
  findSharedEvents({ person }) → { status: 'ok'; person: string; events: EventInfo[] } | Problem
  findSimilarEvents({ event }) → { status: 'ok'; event: EventInfo; events: (EventInfo & { sharedTopics: string[] })[] } | Problem
  ```
  For `more_than_one` people, options read `"Priya Raman (Brightwater Freight Tools)"`, so the user can tell them apart.

- [ ] **Step 1: Write the failing ranking tests**, with small made-up backgrounds
  - Points: past employer 3, school 2, each shared skill 1 up to 3, industry 1; then speaker +2 and senior +1. A shared past employer means a past employer of mine that is their current or past employer.
  - Someone with fewer than 2 shared-background points is left out, even a senior speaker.
  - Best three only. Equal scores are ordered by name.
  - Reasons are plain phrases, e.g. `"worked at Hollowell Analytics, like you"`, `"also went to Northfen University"`, `"shares TypeScript and SQL"`, `"is speaking"`.
- [ ] **Step 2: Write the failing lookup tests**, through the real API
  - Colleagues at Lakeside Data Summit are exactly Priya Raman, Marcus Oyelaran and Ingrid Tallow. Jordan isn't listed.
  - Copperline Dev Days → `ok` with no colleagues.
  - People to meet at Lakeside Data Summit are Helena Ortwin, Dmitri Falk, Amara Nwosu, in that order, each with reasons. No colleagues.
  - `"lakeside"` → `more_than_one`; `"Moonbase Expo"` → `no_match`; `"priya"` → `more_than_one` with companies shown.
  - Tobias's schedule and shared events → `private`.
  - `"me"`, `"myself"` and `"I"` mean Jordan in `getSchedule`.
  - Schedules and shared and similar events list only events from `today` on, by date. Similar means at least 2 shared topics, best three, not the event itself.
  - Winterlight Logistics Forum → `event.alreadyHappened` is true.
  - `no lookup ever mentions a private schedule`: run the three event lookups on every event and the two person lookups on every person. "Tobias Wrenfield" appears only in `private` results and as the name asked about.
- [ ] **Step 3:** Run `npm test`. Expected: the new tests FAIL.
- [ ] **Step 4:** Implement both files.
- [ ] **Step 5:** Run `npm test` and `npm run typecheck`. Expected: PASS. Commit: `feat: the five lookups and who-to-meet ranking`.

### Task 5: The tools and the chatbot loop

**Files:**
- Create: `chatbot/tools.ts`, `chatbot/chatbot.ts`, and `chatbot/model.ts` (types only, finished in Task 6)
- Test: `chatbot/tools.test.ts`, `chatbot/chatbot.test.ts`

**Interfaces:**
- Produces, from `model.ts`:
  ```ts
  interface ToolCall { function: { name: string; arguments: Record<string, unknown> } }
  interface Message { role: 'system' | 'user' | 'assistant' | 'tool'; content: string;
    tool_calls?: ToolCall[]; tool_name?: string; thinking?: string }
  interface Tool { type: 'function'; function: { name: string; description: string; parameters: object } }
  type AskModel = (messages: Message[], tools: Tool[]) => Promise<Message>
  ```
- Produces, from `tools.ts`: `TOOLS: Tool[]` (`find_colleagues`, `suggest_people`, `get_schedule`, `find_shared_events`, `find_similar_events`, each with one required string) and `runTool(client, name: string, args: unknown): Promise<LookupResult | { status: 'bad_request'; message: string }>`.
- Produces, from `chatbot.ts`:
  ```ts
  interface Step { tool: string; args: unknown; result: unknown }
  interface Reply { text: string; steps: Step[]; messages: Message[] }  // messages: the history for the next question
  function ask(question: string, history: Message[], deps: { askModel: AskModel; client: PeopleClient }): Promise<Reply>
  const COULD_NOT_ANSWER = "Sorry, I couldn't work that one out. Try naming the event or person."
  ```

- [ ] **Step 1: Write the failing tool tests**
  - Each tool name runs its lookup.
  - An unknown tool, a missing argument, a number, a blank string, and text over 100 characters each give `bad_request` with a message the model can act on, and send nothing to the API.
- [ ] **Step 2: Write the failing loop tests**, with a scripted `askModel` that replays given messages and records what it was sent
  - No lookup: the text comes back with no steps.
  - One lookup: the second model call includes the assistant message unchanged, followed by a `tool` message with `tool_name` and the result as JSON.
  - Two lookups in one message: both run, and results go back in order.
  - A bad request is sent back to the model, which then succeeds.
  - A model that asks for lookups forever: it's called 5 times with lookups run, then `COULD_NOT_ANSWER`.
  - An empty or whitespace reply → `COULD_NOT_ANSWER`.
  - A follow-up: passing the first reply's `messages` as history puts the earlier question and "which Priya?" in front of the model.
  - History never contains the system message twice.
- [ ] **Step 3:** Run `npm test`. Expected: the new tests FAIL.
- [ ] **Step 4:** Implement. The starting instructions, tuned later on practice wordings only:
  > You help {name}, who works at {company}, with questions about people and events. Today is {date}.
  > Use the lookups for every fact. Never name a person or event that isn't in a lookup result.
  > Pass names to a lookup as the user typed them.
  > Name everyone and every event the lookup returns. For people to meet, give the reasons.
  > If the result is no_match, say you couldn't find it. If more_than_one, ask which one and list the options. If private, say that person keeps their schedule private. If an event already happened, say so.
  > If the question isn't about these people or events, say that's all you can help with.
  > Answer in a few short sentences of plain text.

  Name, company and date come from the API's `ME` query.
- [ ] **Step 5:** Run `npm test` and `npm run typecheck`. Expected: PASS. Commit: `feat: chatbot loop and tools`.

### Task 6: The local model and the chat page

**Files:**
- Modify: `chatbot/model.ts`
- Create: `chatbot/server.ts`, `chatbot/chat.html`
- Test: `chatbot/model.test.ts`, `chatbot/server.test.ts`

**Interfaces:**
- Produces, from `model.ts`: `createOllama(options: { model: string; seed?: number; url?: string; fetch?: typeof fetch }): AskModel`, `DEFAULT_MODEL: string`, and `class ModelUnavailable extends Error` whose message includes the command that fixes it.
- Produces, from `server.ts`: `createChatServer(deps: { askModel: AskModel; createClient: () => PeopleClient }): http.Server`. `GET /` serves the page. `POST /api/ask` takes `{ session: string; question: string }` and returns `{ text, steps, calls }` or `{ error }`.

- [ ] **Step 1:** Ask the owner to install Ollama by typing `! winget install Ollama.Ollama`. Check that `http://localhost:11434/api/version` answers. Then pull `qwen3:14b`.
- [ ] **Step 2: Write the failing model tests**, with a fake `fetch`
  - Sends `POST /api/chat` with `stream: false`, `think: false`, the messages and tools, and `options` of `temperature: 0.2`, `num_ctx: 8192` and the seed if given.
  - Returns `message` from the response.
  - Refused connection → `ModelUnavailable` telling the user to start Ollama. A 404 for the model → `ModelUnavailable` containing `ollama pull <model>`.
- [ ] **Step 3: Write the failing server tests**, with a scripted model
  - A question returns text, steps and the GraphQL calls it made.
  - Two questions in one session share history. Another session doesn't see it.
  - Blank, over 500 characters, or not `application/json` → 400 with a message. (Requiring JSON also stops other websites posting to it.)
  - The model fails on one question → `{ error }` with the fix. The next question in that session works, and the failed one isn't in its history.
  - `PeopleApiDown` → `{ error }` naming `npm run api`.
- [ ] **Step 4:** Run `npm test`. Expected: the new tests FAIL.
- [ ] **Step 5:** Implement. The page has a message list, an input, a "thinking" state that blocks a second send, four example questions to click, and under each answer a closed "What it looked up" section with the lookup and the GraphQL. Show all model and API text with `textContent`, never `innerHTML`.
- [ ] **Step 6:** Run `npm test` and `npm run typecheck`. Expected: PASS.
- [ ] **Step 7:** Run `npm run dev` and ask, in a browser: the owner's two original questions about Lakeside Data Summit, "what's priya going to?" followed by "the one at Hollowell", and Tobias's schedule. Expected: right answers, or misses noted for Task 8. Stop the servers.
- [ ] **Step 8:** Commit: `feat: local model and chat page`.

### Task 7: The question set, the checker and the scoring run

**Files:**
- Create: `score/questions.ts`, `score/check.ts`, `score/run.ts`
- Test: `score/questions.test.ts`, `score/check.test.ts`, `score/run.test.ts`

**Interfaces:**
- Produces:
  ```ts
  type Expect =
    | { kind: 'names'; tool: string; about: string; names: string[] }
    | { kind: 'no_match' } | { kind: 'which_one'; options: string[] }
    | { kind: 'private'; person: string } | { kind: 'off_topic' }
  interface Question { id: string; title: string; expect: Expect; wordings: { text: string; set: 'practice' | 'held-back' }[] }
  const QUESTIONS: Question[]
  interface Known { people: string[]; events: string[]; otherNames: string[] }  // otherNames: companies, schools, cities, titles, skills
  function check(expect: Expect, wording: string, reply: { text: string; steps: Step[] }, known: Known):
    { correct: boolean; why: string[] }  // why: what was wrong, empty when correct
  function score(options): Promise<Results>  // in run.ts; takes the model, set, runs and dependencies
  ```
- Produces `score/results.json`, which the website reads:
  ```ts
  interface Results {
    model: string; measuredOn: string /* YYYY-MM-DD */; hardware: { gpu: string; cpu: string }; runsPerWording: number;
    correct: number; runs: number;
    questions: { id: string; title: string; trick: boolean; correct: number; runs: number;
      examples: { wording: string; correctRuns: number; correct: boolean; why: string[]; answer: string;
        steps: Step[]; calls: GraphQLCall[] }[] }[]
  }
  ```
  `correct`, `why`, `answer`, `steps` and `calls` in an example are from that wording's **first** run, right or wrong.

- [ ] **Step 1: Write the failing question tests**
  - 5 normal questions with 8 wordings (3 practice, 5 held-back) and 4 trick questions with 3 wordings (1 practice, 2 held-back): 52 wordings, 33 held-back. No wording appears twice.
  - Each `names` question's expected names, typed by hand, equal what the lookup returns. A mismatch means one of them is wrong.
- [ ] **Step 2: Write the failing checker tests**
  - Correct: the right lookup on the right event and every expected name. Full names, or a first name only one person has.
  - Wrong, each with its own reason: a missing name; an extra known person or event; the wrong lookup; the right lookup on the wrong event; no lookup at all.
  - An invented "Carla Benning" is wrong. Company names, job titles, the visitor's own name, words from the question and the first word of a sentence are not mistaken for invented people.
  - `no_match` needs wording that says it couldn't be found, and no names. `which_one` needs every option and a question. `private` needs the word "private" and no events. `off_topic` needs a polite refusal and no known names.
  - Curly apostrophes in the model's text make no difference.
- [ ] **Step 3: Write the failing run tests**, with a scripted model
  - Each wording runs the given number of times with seeds 1, 2, 3…, each with empty history and a new client.
  - Totals add up, and the example is the first run even when it's wrong and later ones are right.
  - A practice run writes under `score/practice/` and never touches `results.json`.
  - A model failure stops the run with an error and writes nothing. It is not counted as a miss.
- [ ] **Step 4:** Run `npm test`. Expected: the new tests FAIL.
- [ ] **Step 5:** Implement. `npm run score -- --set practice --model <name>` and `--set held-back`, 5 runs by default. It starts its own people API and prints a line per wording. Hardware comes from `nvidia-smi` and `os.cpus()`: never the machine or user name.
- [ ] **Step 6:** Run `npm test` and `npm run typecheck`. Expected: PASS. Commit: `feat: reliability scoring`.

### Task 8: Pick the model, tune, and take the real score

**Files:**
- Modify: `chatbot/model.ts` (`DEFAULT_MODEL`), `chatbot/chatbot.ts` (instructions), `chatbot/tools.ts` (descriptions)
- Create: `score/results.json` (by script)

- [ ] **Step 1:** Pull `qwen3.5:9b` and `qwen3.5:27b`. Run the practice set on all three models with the starting instructions.
- [ ] **Step 2:** Read every miss. If the checker was wrong, add a failing checker test first, then fix it. If the chatbot was wrong, adjust instructions or tool descriptions, never with a name or wording from the questions. Rerun all three. Stop when a round brings no gain, or after 5 rounds.
- [ ] **Step 3:** Set `DEFAULT_MODEL` to the best practice score; on a tie, the smallest. If none reaches 90%, stop and show the owner the misses before going on.
- [ ] **Step 4:** Pause and invite the owner to add held-back wordings of their own to `score/questions.ts`. Update the counts in its test to match.
- [ ] **Step 5:** Commit everything, then run the held-back set once. Keep whatever it scores. A rerun is allowed only for a crash or a checker bug, and a checker fix is noted in the README.
- [ ] **Step 6:** Search `results.json` for the user name, machine name and home folder. Expected: none. Commit: `feat: measured reliability results`.

### Task 9: The clips

**Files:**
- Create: `record/record.ts`, `record/clips.ts`
- Create (by script): `docs/same-question.mp4`, `docs/who-to-meet.mp4`, `docs/private-schedule.mp4`, a `.png` poster for each, and `docs/clips.json`
- Test: `record/clips.test.ts` (add `record` to the `test` script's folders)

**Interfaces:**
- Produces: `CLIPS: { name: string; questions: string[] }[]`, `speedFor(seconds: number): number` (1 up to 30 seconds, otherwise what brings it to 30, rounded up to one decimal), and `docs/clips.json` as `{ name, seconds, speed }[]`, so captions can state any speed-up.

- [ ] **Step 1:** Write failing tests for `speedFor` (12 → 1, 30 → 1, 45 → 1.5, 61 → 2.1) and for `CLIPS`: three clips; the first has four wordings of the colleagues question; the third asks for Tobias's schedule three ways.
- [ ] **Step 2:** Implement `clips.ts`. Run `npm test`. Expected: PASS.
- [ ] **Step 3:** Write `record.ts`: start both servers, open the page at 1280×800 in Playwright, type and send each question, wait for each answer, and save raw video to `recordings/`. Then ffmpeg makes an H.264 MP4 (`yuv420p`, `+faststart`, no audio) and a poster from the last frame. Fail if a clip is over 3 MB. Add a `setup:record` script that installs Playwright's Chromium.
- [ ] **Step 4:** Run `npm run record` and watch all three clips. Expected: correct answers, readable text, nothing personal on screen. Don't re-record to hide a wrong answer: show it to the owner.
- [ ] **Step 5:** Commit: `feat: recorded clips`.

### Task 10: README, CI and the pull request

**Files:**
- Modify: `README.md` (rewritten), `LICENSE` (unchanged)
- Create: `.github/workflows/ci.yml`

- [ ] **Step 1:** Write the README: what it is and that all data is made up; a poster linking to each clip; the score, with a link to `score/results.json`; setup (Node 26, Ollama, the model, `npm install`, `npm run dev`); the diagram from the design doc; how private schedules and batching work; how the score is measured, including practice and held-back; and where the old version is (`graphql-showcase-v1`).
- [ ] **Step 2:** Add a **Read the code in this order** section: `people-api/`, `people-client.ts`, `match.ts`, `lookups.ts`, `rank.ts`, `tools.ts`, `model.ts`, `chatbot.ts`, `server.ts`, `score/`. Each gets one line on what it does and one small thing to change and try, with the command that shows the effect.
- [ ] **Step 3:** Add CI for pull requests and `main`: Node from `.nvmrc`, `npm ci`, `npm run typecheck`, `npm test`. It needs no Ollama, Playwright browser or ffmpeg.
- [ ] **Step 4:** Follow the README from a fresh clone in a temporary folder. Expected: install, tests and `npm run dev` all work.
- [ ] **Step 5:** Commit, push the branch and the `graphql-showcase-v1` tag, and open the pull request. Expected: CI passes. Don't merge.
- [ ] **Step 6:** Walk the owner through the code in the README's order, one file at a time.
- [ ] **Step 7:** After the owner merges, and once they say go: rename the repo with `gh repo rename event-chatbot`, update its description, point the local remote at the new address, and check that the old link redirects. Then write the website page's plan.
