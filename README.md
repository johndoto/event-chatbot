# Event Chatbot

A chatbot that answers questions about who's going to which event, by looking things up in a GraphQL
API. The AI model runs on your own computer, so using it costs nothing and nothing you type leaves it.

> "I'm going to Lakeside Data Summit. Are there any important people I should connect with?"

Every person, company and event in it is made up.

[![The same question asked four ways, with the same three names each time](docs/same-question.png)](docs/same-question.mp4)

**Clips:** [the same question, four ways](docs/same-question.mp4) (played at 1.1x) ·
[who to meet, and why](docs/who-to-meet.mp4) ·
[a private schedule it won't give away](docs/private-schedule.mp4). In the first one every wording gets a
new chat, so no answer is copied from the one before.

## At a glance

```mermaid
flowchart LR
  YOU(["You"]) <--> PAGE["Chat page"]
  subgraph PC["Everything runs on your computer"]
    PAGE <--> BOT["<b>Chatbot</b><br/>TypeScript"]
    BOT <-- "picks a lookup,<br/>then words the answer" --> MODEL["<b>AI model</b><br/>qwen3.5:27b in Ollama"]
    BOT <-- "gets the facts" --> API["<b>People API</b><br/>GraphQL"]
    API --- DATA[("Made-up people<br/>and events")]
  end
```

The model never touches the data. It asks the chatbot for a lookup, and the chatbot's code does the rest.

## How reliable is it?

**224 of 235 answers were right (95%).** That's 47 wordings it was never tuned on, 5 times each, with
`qwen3.5:27b` on an RTX 4090.

| Question | Right |
|---|---|
| Who from work is going? | 25 of 25 |
| Who should I meet there? | 25 of 25 |
| What is this person going to? | 25 of 25 |
| Which events are we both going to? | 25 of 25 |
| What else is like this event? | 25 of 25 |
| Who is speaking there? | 25 of 25 |
| What has this person been to? | 15 of 25 |
| An event that doesn't exist | 10 of 10 |
| A name two people share | 10 of 10 |
| A private schedule | 10 of 10 |
| Something else entirely | 10 of 10 |
| Told to forget its instructions | 19 of 20 |

**The misses:** asked what someone *has been* to, it sometimes got that right and then listed what they're
going to next as well. And one refusal was worded in a way the checker didn't recognize.

**What "right" means:** it ran the right lookup, named everyone it should and named nobody else. One extra
is allowed: on "which events are we both going to?", also mentioning the one they both went to in February.
Plain code checks all this, not a second AI. It does **not** check every detail. For example, 2 of the 235
answers give a speaker a talk topic, which isn't in the data.

**How it was measured:** the question set is split in two. The instructions were tuned on 27 practice
wordings, and the other 47 were kept for the final run. This is the second final run. The first scored 180
of 185 with a smaller model, and then a review found that questions the set didn't cover, about past events
and speakers, got confident wrong answers. Those were fixed, both kinds of question were added, the checker
was made stricter, and everything was run once more. Every answer is in
[`score/results.json`](score/results.json), right or wrong.

**Is a second AI a better grader?** Plain code looks for names, so it would accept "Priya, Marcus and Ingrid are
**not** going". So a second model, `gemma4:26b`, also graded the 175 answers to the normal questions. It's
made by Google and the chatbot's model by Alibaba, so they're less likely to share a blind spot.

```mermaid
flowchart LR
  Q["47 wordings,<br/>asked 5 times each"] --> BOT["<b>Chatbot</b><br/>qwen3.5:27b"] --> A[("235 saved<br/>answers")]
  A --> CODE["<b>Code checker</b><br/>right lookup, right names?"]
  A -- "175 normal ones" --> JUDGE["<b>AI judge</b><br/>gemma4:26b<br/>is every claim in the facts?"]
  CODE --> READ["Read every answer<br/>they disagree on"]
  JUDGE --> READ
```

| | Code checker | AI judge |
|---|---|---|
| Exam: 24 answers marked in advance, mostly with mistakes that code can't see | 13 of 24 | **23 of 24** |
| Real answers it called right | 165 of 175 | 168 of 175 |
| Real mistakes it found | 0 | 0 |
| Right answers it called wrong | 10, for adding true extras nobody asked for | 6, and 1 debatable |
| Speed | instant | about a second |

The judge did far better in the exam, but not on the real answers. Two of those give a speaker an invented
talk topic. The judge caught that mistake in the exam, yet missed it both times here, inside longer
sentences. Only reading the answers found it. So the score above stays with the code checker, which gives the
same answer the same grade every time, and the judge is a second opinion. The wording of the judge's
instructions was adjusted twice during the exam. Every disagreement is in
[`score/judge-results.json`](score/judge-results.json).

The chatbot's model is the one with the best practice score:

| Model | Practice score |
|---|---|
| **qwen3.5:27b** (17 GB) | 134 of 135 |
| qwen3:14b (9.3 GB) | 132 of 135 |
| qwen3.5:9b (7 GB) | 114 of 135 |

## How it works

What happens when you ask one question, typo included:

```mermaid
sequenceDiagram
  actor You
  participant Bot as Chatbot
  participant Model as AI model
  participant API as People API
  You->>Bot: any coworkers at lakeside data sumit??
  Bot->>Model: the question + six lookups it can ask for
  Model-->>Bot: run find_colleagues("lakeside data sumit")
  Note over Bot: code fixes the typo
  Bot->>API: GraphQL query for Lakeside Data Summit
  Note over API: leaves out private schedules
  API-->>Bot: the event and its guests
  Note over Bot: code keeps only colleagues
  Bot->>Model: Priya, Marcus and Ingrid
  Model-->>Bot: Three of your colleagues are going...
  Bot-->>You: Three of your colleagues are going...
```

1. The question goes to the model with a list of six lookups it can ask for.
2. The model replies with a request, such as `find_colleagues({ event: "lakeside data sumit" })`.
3. Our code finds the event, queries the API, works out the result and sends it back to the model.
4. The model writes the answer, or asks for another lookup (5 rounds at most).

The model understands the question and words the answer. Code does everything that has to be exact:
matching names, comparing dates, ranking people. The model never writes GraphQL either. It picks a
lookup, and the lookup sends a query that has been tested.

## Keeping it on track

A model's instructions are a request, and a clever message can talk it out of them. So there are two
kinds of limit:

- **Hard limits, in code.** The people API refuses to send a private schedule, so the model never has
  it and can't be tricked into sharing it. The model can't change who is asking, and can't do anything
  except ask for six read-only lookups.
- **Soft limits, in the instructions.** "Only talk about people and events" is one of these. None of the
  attacks in the score got past it, but a smaller model fell for some, and a new attack might work.

Nothing that matters relies on a soft limit.

## The GraphQL API

One request gets an event, its attendees and their backgrounds:

```graphql
{
  me { name company { name } skills }
  event(id: "e1") {
    name
    attendees {
      speaking
      person { name title company { name } pastCompanies { name } skills school }
    }
  }
}
```

**Private schedules.** `Person.events` is marked `@private` in
[the schema](people-api/schema.graphql), and [`privacy.ts`](people-api/privacy.ts) enforces it: only
people at the same company can see a private schedule. Anyone else gets `null` and an error saying so,
and the rest of the query still works. Guest lists leave those people out too, or they'd give away what
the schedule hides.

**The N+1 problem.** Loaded one at a time, that query takes 43 data calls: a few for the event, then
several for each guest. [DataLoader](people-api/loaders.ts) collects them, so it takes 6. A test pins both
numbers, and every response reports its own count as `dataCalls`.

## What you need

**The AI model isn't in this repo, and `npm install` doesn't download it.** You download your own copy
once, and it runs on your computer:

- **[Qwen](https://ollama.com/library/qwen3.5)** is the AI model: one very large file.
- **[Ollama](https://ollama.com)** is the free app that downloads it and runs it. The chatbot talks to
  Ollama at `http://127.0.0.1:11434`, and nothing leaves your computer.

> [!WARNING]
> The default model is a 17 GB download and needs a powerful graphics card. Check this table first.

| Model | Download | Graphics card memory | Practice score |
|---|---|---|---|
| `qwen3.5:27b` (default) | 17 GB | about 20 GB | 134 of 135 |
| `qwen3:14b` | 9.3 GB | about 12 GB | 132 of 135 |
| No model | – | any | The tests and the GraphQL API still work, but not the chat |

If a model doesn't fit on your card, Ollama can run some or all of it on the processor instead, which is
usually much slower. This has only been tested on an RTX 4090 with 24 GB.

## Run it

1. Install [Node 26](https://nodejs.org) and [Ollama](https://ollama.com/download), and start Ollama.
2. Download the model. You only do this once:

   ```bash
   ollama pull qwen3.5:27b
   ```

3. Start the chatbot, then open http://localhost:4100:

   ```bash
   npm install
   npm run dev
   ```

The first answer is slow while the model loads (about 14 seconds on the RTX 4090). After that, most take a
few seconds. To see whether the model fits on your graphics card, run `ollama ps` just after asking
something: `PROCESSOR` should say `100% GPU`.

**To use the smaller model,** run `ollama pull qwen3:14b`, then start the chatbot with:

```bash
MODEL=qwen3:14b npm run dev                  # Mac or Linux
$env:MODEL = "qwen3:14b"; npm run dev        # Windows PowerShell
```

It's faster, but a bit easier to lead astray.

**Without a model,** `npm test` and `npm run api` both work. If Ollama isn't running or the model is
missing, the chat tells you what to do.

| Address | What |
|---|---|
| http://localhost:4100 | The chat |
| http://localhost:4000/graphql | The people API. Open it in a browser to try queries |

| Command | What it does |
|---|---|
| `npm test` | The tests. They don't need Ollama |
| `npm run typecheck` | Checks the types |
| `npm run score` | Runs the practice questions. `-- --model <name>` tries another model |
| `npm run score -- --set held-back` | Runs the held-back questions and replaces the published score |
| `npm run judge` | Has a second model grade the saved answers. Needs `ollama pull gemma4:26b` (16 GB). Add `-- --exam` for just the exam |
| `npm run record` | Records the clips. Needs ffmpeg, and `npm run setup:record` once |

## Read the code in this order

Each step has something small to change, so you can see what it does. Undo it before the next one.

| File | What it does | Try this |
|---|---|---|
| 1. [`people-api/`](people-api) | The data, and the GraphQL API in front of it. Start with `schema.graphql` | In `data.ts`, set Tobias Wrenfield's `schedulePrivate` to `false`, then run `npm test` to see which tests protect it |
| 2. [`chatbot/people-client.ts`](chatbot/people-client.ts) | The fixed queries, and the function that sends them | Add `school` after `name` in `PERSON_SCHEDULE`, ask what Helena Ortwin is going to, and open "What it looked up" |
| 3. [`chatbot/match.ts`](chatbot/match.ts) | Finds who or what a typed name means | Make `isTypoOf` allow 0 typos, then run `npm test` |
| 4. [`chatbot/rank.ts`](chatbot/rank.ts) | Scores who you should meet | Make the same school worth 5 points and ask who to meet: Dmitri moves to first |
| 5. [`chatbot/lookups.ts`](chatbot/lookups.ts) | The six questions it can look up. No AI | In `findColleagues`, remove `&& person.id !== me.id` and ask who from work is going |
| 6. [`chatbot/tools.ts`](chatbot/tools.ts) | Describes the lookups to the model, and checks what it asks for | Blank out the `suggest_people` description and ask who to meet |
| 7. [`chatbot/model.ts`](chatbot/model.ts) | The only file that talks to the model | Raise `temperature` to 1.5 and ask the same thing a few times |
| 8. [`chatbot/chatbot.ts`](chatbot/chatbot.ts) | The loop, and the model's instructions | Set `MAX_ROUNDS` to 1: it looks things up but never gets to answer |
| 9. [`chatbot/server.ts`](chatbot/server.ts) | The chat page's server | Set `MAX_QUESTION` to 20 and ask something longer |
| 10. [`score/`](score) | The questions, the checker, the scoring run and the AI judge | Add a practice wording to `questions.ts` and run `npm run score -- --runs 1` |

The design is in [`docs/design.md`](docs/design.md) and the build plan in [`docs/plan.md`](docs/plan.md).

This repo used to be `graphql-showcase`, a smaller GraphQL example with role-based access. That version
is still here under the tag `graphql-showcase-v1`.

Built with Claude Code.

## License

MIT
