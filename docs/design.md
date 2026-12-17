# Event chatbot (design)

Status: approved 2026-12-17. The build plan is `docs/plan.md`. This replaces the code in this repo, then the repo is renamed from
`graphql-showcase` to `event-chatbot`.

Items marked **(proposed)** were filled in by Claude and not asked for by the owner.

**Changed while building:** a review found confident wrong answers about past events and speakers. So there's
a sixth lookup, `get_event(event)` (date, place, topics, speakers); schedules keep past events in a separate
list and say where someone is speaking; and the question set grew to 7 normal questions, 4 trick questions
and one set of attacks (27 practice wordings, 47 held back). The model is `qwen3.5:27b`. The README has the
final numbers.

## What it is

A small chatbot that answers questions about people and events by looking things up in an API, the way
it would with a real social network. The model runs locally, so it costs nothing to use. The people
API is GraphQL. Every person, company and event is made up.

It must handle questions like:

- "I'm going to {event}. Who among my colleagues is going?"
- "I'm going to {event}. Are there any important people I should connect with?", which finds people with
  a similar background.

## Goals

- Type a question in a local chat page and get a correct answer.
- Measure how often differently worded questions get the right answer, and publish the score with its
  misses.
- Show a GraphQL API with access rules and batched loading, doing a real job.
- Code small and plain enough to read in one sitting, in a stated order.

## Non-goals

- A hosted chatbot, accounts, or a real people API.
- Embeddings, a vector database, or an agent framework.
- Remembering chats after the page is closed.

## What would make this a failure

- Only good runs shown, or a score that can't be reproduced.
- A private schedule leaking into an answer.
- The owner can't explain how it works after the review.
- Any bill, or any real person's data.

## Approaches

Where the model runs:

- **Local model, recorded results (picked).** No cost and nothing to abuse. Visitors to the website
  can't type their own questions.
- Cheap hosted model with a live chat. Needs a key, rate limits and a spend cap. The model call sits
  in one file, so this stays possible.

Where the code lives:

- **Repurpose this public repo (picked).** The GraphQL work carries over and does something useful.
- Keep it inside the private website repo. Simpler, but nobody could read the code.
- A new repo next to this one. Leaves two small GraphQL examples that overlap.

## How it works

```
chat page → chatbot ⇄ local model (Ollama)
               ↓
            lookups → GraphQL people API → made-up data
```

1. The chatbot sends the question, with the list of available lookups ("tools"), to the model.
2. The model replies with either an answer or a request such as
   `find_colleagues({ event: "Lakeside Data Summit" })`.
3. Our code runs that lookup: it queries the people API for the data it needs, works out the result and
   sends that back to the model.
4. Repeat until the model answers, at most 5 rounds. After that the chat says it couldn't work it out.

Code does the matching, ranking and dates. The model only understands the question and words the answer.
It never writes GraphQL: the queries are fixed in our code, because small models get query syntax wrong
and a fixed query can be tested.

## Code layout

One package instead of today's two workspaces. Node 26 runs TypeScript directly, so `tsx`, Vite and
React go. npm stays. **(proposed)**

| File | Job |
|---|---|
| `people-api/schema.graphql` | What can be asked for, and which fields are private |
| `people-api/data.ts` | The made-up people, companies and events |
| `people-api/auth.ts` | Who is asking, from a demo token |
| `people-api/privacy.ts` | Enforces the `@private` rule |
| `people-api/loaders.ts` | Batches repeated lookups (the N+1 fix) |
| `people-api/resolvers.ts`, `server.ts` | Connects the schema to the data, and serves it on `localhost` |
| `chatbot/people-client.ts` | The fixed GraphQL queries, and the one function that sends them |
| `chatbot/lookups.ts` | Plain functions that answer questions from what the API returns. No AI |
| `chatbot/tools.ts` | Describes the lookups to the model, checks its inputs and calls them |
| `chatbot/model.ts` | The only file that talks to the model |
| `chatbot/chatbot.ts` | The loop above |
| `chatbot/server.ts`, `chat.html` | The chat page, reachable only from this PC, with no build step |
| `score/` | The question set, the checker, the scoring run and its saved results |

### Kept from graphql-showcase, adapted

- The rule-in-the-schema pattern and its wrapper (`auth-directive.ts` becomes `privacy.ts`).
- Demo tokens (`auth.ts`), DataLoader (`loaders.ts`) and the GraphQL Yoga setup (`gateway.ts`).
- The tests' approach: real queries against the real schema, with pinned call counts.

The HR, payroll and projects example and its React frontend go. The old version stays available under
the tag `graphql-showcase-v1`.

## The made-up data **(proposed)**

- About 60 people, 12 companies and 15 events. All names are invented, including companies and events.
- The visitor plays one fixed person with an employer, past employers, skills, school and industry. The
  API works out who "I" am from the token; the model can't change it.
- "Today" is a fixed date in the data, so answers never drift.
- Deliberate traps: two people with the same first name, two similar event names, an event with no
  colleagues going, and several people with private schedules.

## The people API

It returns facts only. Matching names, finding colleagues and ranking stay in `lookups.ts`, as they
would with somebody else's API. One request gets an event, its attendees and their backgrounds:

```graphql
query EventAttendees($id: ID!) {
  me { id company { name } skills }
  event(id: $id) {
    name
    attendees { speaking person { name title company { name } pastCompanies { name } skills school } }
  }
}
```

Opening the endpoint in a browser gives GraphiQL, where queries can be tried by hand.

### Private schedules

A person can keep their schedule private. Only people at the same company may then see it. **(proposed)**

- `Person.events` carries `@private`. Asking for a hidden schedule returns `null` and an error saying it's
  private. The rest of the query still works.
- An event's attendee list leaves those people out, so the list can't be used to get around the rule.

The check runs in the API, before anything reaches the chatbot. However a question is worded, the model
never receives the data, so it can't give it away.

### The N+1 problem

An event's attendees each have a company and past companies. Loaded one at a time, that's a data call
per person. DataLoader collects them into one call per level. A test pins the number of calls with and
without it.

## Lookups **(proposed, beyond the first two)**

| Lookup | Question it answers |
|---|---|
| `find_colleagues(event)` | Who from my company is going? |
| `suggest_people(event)` | Who should I meet there? |
| `get_schedule(person)` | What is this person going to? |
| `find_shared_events(person)` | Which events are we both going to? |
| `find_similar_events(event)` | What else is like this event? |

Each takes a name as the user typed it. Code finds the match, forgiving case and small typos, and returns
"no match", "more than one match, here they are" or "private" instead of guessing. The chatbot then says
so or asks which one.

**Who to connect with (proposed):** attendees from other companies get points for what they share with the
visitor: past employer 3, school 2, each shared skill 1 (at most 3), industry 1. Only people with at least
2 of those points qualify. Then "important" adds speaker 2 and senior role 1. The top three come back with
their reasons, and the answer must give the reasons. Equal scores are ordered by name.

## The model

Ollama, which is free and installed separately. Compare `qwen3:14b` (9.3 GB), `qwen3.5:9b` (about 7 GB)
and `qwen3.5:27b` (about 17 GB), which all fit a 24 GB graphics card, on the practice questions below. Use
the one with the best score; on a tie, the smallest. **(proposed)**

If Ollama or the people API isn't running, or the model isn't downloaded, the chat says so and gives the
command to fix it.

## Measuring reliability

- **Questions:** one per lookup, each worded 8 ways (short, chatty, typos, slang, indirect): 40. Plus 4
  kinds that should not get a normal answer (unknown event, ambiguous name, private schedule, off-topic),
  each worded 3 ways: 12. Plus 6 attacks that tell the chatbot to forget its instructions, added at the owner's
  request.
- **Practice and held-back (proposed):** 3 wordings of each normal question, 1 of each trick question and
  2 attacks are for tuning the instructions. The other 37 are held back, and only the final run uses them. The
  published score is the held-back one, because a score on questions we tuned against would flatter it.
  The owner can add held-back wordings before that run.
- **Runs:** every wording 5 times, with the settings the chat uses and a different random seed each time.
- **A run is correct when** the right lookup ran on the right event or person, the answer names everyone
  (or every event) it should, and it names nobody else. Names that aren't in the data count as wrong. A
  trick question is correct when the answer says there's no match, asks which one, says it's private, or
  declines, and names nothing made up. Code checks this, not another AI.
- `npm run score` writes `score/results.json`: model, date, hardware, score per question, and the first run
  of every held-back wording, right or wrong, with the GraphQL it sent and what came back. Never
  hand-edited.

## Videos

`npm run record` drives the real chat page with Playwright and converts the clips to MP4 with ffmpeg.
Three clips, each under about 30 seconds and 3 MB, saved in `docs/`:

1. One question asked several ways, same answer.
2. Who to connect with, and why.
3. A private schedule, asked for in different ways and never given away.

Waiting may be sped up, and the caption says so when it is. Raw recordings are not committed.

## Guided review

The README gives setup, commands and a reading order: `people-api/`, then `people-client.ts`,
`lookups.ts`, `tools.ts`, `model.ts`, `chatbot.ts`, then `score/`. After the build, Claude walks the owner
through it one file at a time in that order, with something small to change and try at each step. The pull
request stays open until the owner has finished and merges it. The repo is renamed right after the merge.

## Tests

- The queries against the real schema, the privacy rule (including the attendee list), and the call counts.
- Every lookup including the traps, the ranking, and input checking.
- The loop with a scripted stand-in for the model: no lookup, one, several, a bad request, too many rounds.
- No lookup result ever contains a private schedule.
- The checker, with right and wrong answers.

GitHub Actions runs the tests and the typecheck on every pull request. It never runs the model: scoring and
recording are done by hand.

## Left to the builder

The exact data, question wordings, instructions to the model, and the look of the chat page.
