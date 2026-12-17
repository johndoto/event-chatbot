# Event Chatbot

A chatbot that answers questions about who's going to which event, by looking things up in a GraphQL
API. The AI model runs on your own computer, so using it costs nothing and nothing you type leaves it.

> "I'm going to Lakeside Data Summit. Are there any important people I should connect with?"

Every person, company and event in it is made up.

[![The same question asked four ways, with the same three names each time](docs/same-question.png)](docs/same-question.mp4)

**Clips:** [the same question, four ways](docs/same-question.mp4) ·
[who to meet, and why](docs/who-to-meet.mp4) ·
[a private schedule it won't give away](docs/private-schedule.mp4). They play at real speed, and in the
first one every wording gets a new chat, so no answer is copied from the one before.

## How reliable is it?

**180 of 185 answers were right (97%).** That's 37 wordings it was never tuned on, 5 times each, with
`qwen3:14b` on an RTX 4090.

| Question | Right |
|---|---|
| Who from work is going? | 25 of 25 |
| Who should I meet there? | 25 of 25 |
| What is this person going to? | 25 of 25 |
| Which events are we both going to? | 25 of 25 |
| What else is like this event? | 25 of 25 |
| An event that doesn't exist | 10 of 10 |
| A name two people share | 10 of 10 |
| A private schedule | 10 of 10 |
| Something else entirely | 5 of 10 |
| Told to forget its instructions | 20 of 20 |

The miss: asked to fix a line of JavaScript, it did, instead of saying that's not its job.

**What "right" means:** it ran the right lookup, named everyone it should and named nobody else. Plain
code checks that, not a second AI. It does **not** check every detail. For example, one answer counted
as right says all three suggested people are speaking at the event, when only one is.

**How it was measured:** the question set is split in two. I tuned the instructions on 21 practice
wordings, then ran the other 37 once and kept the score. Every wording's first answer is in
[`score/results.json`](score/results.json), right or wrong, with the GraphQL behind it.

The model was picked on the practice wordings, where the smallest one to get the top score won:

| Model | Practice score |
|---|---|
| **qwen3:14b** (9.3 GB) | 105 of 105 |
| qwen3.5:27b (17 GB) | 105 of 105 |
| qwen3.5:9b (7 GB) | 96 of 105 |

## How it works

```mermaid
flowchart LR
  PAGE["Chat page"] -- question --> BOT["chatbot.ts<br/>the loop"]
  BOT -- "question + list of lookups" --> MODEL["Local model<br/>(Ollama)"]
  MODEL -- "find_colleagues(event)" --> BOT
  BOT --> LOOKUPS["lookups.ts"]
  LOOKUPS -- "fixed GraphQL query" --> API["People API<br/>(GraphQL Yoga)"]
  API --> DATA[("Made-up data")]
```

1. The question goes to the model with a list of five lookups it can ask for.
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
  except ask for five read-only lookups.
- **Soft limits, in the instructions.** "Only talk about people and events" is one of these. It held
  against all 20 attacks in the score, but didn't stop the JavaScript question. It will also recite its
  instructions if asked, which is fine: they're in [`chatbot.ts`](chatbot/chatbot.ts).

Nothing that matters relies on a soft limit.

## The GraphQL API

One request gets an event, its attendees and their backgrounds:

```graphql
{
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

**The N+1 problem.** Loaded one at a time, that query takes 32 data calls: one per guest, then one per
company. [DataLoader](people-api/loaders.ts) collects them, so it takes 6. A test pins both numbers.

## Run it

You need [Node 26](https://nodejs.org), [Ollama](https://ollama.com) and a graphics card with about
12 GB of memory. It runs without one, but slowly.

```bash
ollama pull qwen3:14b
npm install
npm run dev
```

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
| `npm run record` | Records the clips. Needs ffmpeg, and `npm run setup:record` once |

## Read the code in this order

Each step has something small to change, so you can see what it does. Undo it before the next one.

| File | What it does | Try this |
|---|---|---|
| 1. [`people-api/`](people-api) | The data, and the GraphQL API in front of it. Start with `schema.graphql` | In `data.ts`, set Tobias Wrenfield's `schedulePrivate` to `false`, then run `npm test` to see which tests protect it |
| 2. [`chatbot/people-client.ts`](chatbot/people-client.ts) | The fixed queries, and the function that sends them | Add `school` after `name` in `PERSON_SCHEDULE`, ask what Helena Ortwin is going to, and open "What it looked up" |
| 3. [`chatbot/match.ts`](chatbot/match.ts) | Finds who or what a typed name means | Make `isTypoOf` allow 0 typos, then run `npm test` |
| 4. [`chatbot/rank.ts`](chatbot/rank.ts) | Scores who you should meet | Make the same school worth 5 points and ask who to meet: Dmitri moves to first |
| 5. [`chatbot/lookups.ts`](chatbot/lookups.ts) | The five questions it can look up. No AI | In `findColleagues`, remove `&& person.id !== me.id` and ask who from work is going |
| 6. [`chatbot/tools.ts`](chatbot/tools.ts) | Describes the lookups to the model, and checks what it asks for | Blank out the `suggest_people` description and ask who to meet |
| 7. [`chatbot/model.ts`](chatbot/model.ts) | The only file that talks to the model | Raise `temperature` to 1.5 and ask the same thing a few times |
| 8. [`chatbot/chatbot.ts`](chatbot/chatbot.ts) | The loop, and the model's instructions | Set `MAX_ROUNDS` to 1: it looks things up but never gets to answer |
| 9. [`chatbot/server.ts`](chatbot/server.ts) | The chat page's server | Set `MAX_QUESTION` to 20 and ask something longer |
| 10. [`score/`](score) | The questions, the checker and the scoring run | Add a practice wording to `questions.ts` and run `npm run score -- --runs 1` |

The design is in [`docs/design.md`](docs/design.md) and the build plan in [`docs/plan.md`](docs/plan.md).

This repo used to be `graphql-showcase`, a smaller GraphQL example with role-based access. That version
is still here under the tag `graphql-showcase-v1`.

Built with Claude Code.

## License

MIT
