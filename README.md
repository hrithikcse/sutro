# Sutro (সূত্র)

**Answers with sources. Honest when there are none.**

A course library that answers students' questions **only from sources students have added**, cites each one, and says so when it doesn't know. A question it can't answer becomes a visible gap. When someone fills the gap and the answer is accepted, Ask can cite it from then on.

**[Try it live](https://sutro-eight.vercel.app)**. No sign-up needed: press Sign in, then "Try the demo account".

![Sutro home page](docs/sutro-home.png)

## The name

*Sutro* (সূত্র) means "source" in Bangla. It is also the word for a formula, and for a clue. The app only answers when it has one.

## Why it exists

General chatbots answer course questions confidently whether or not they are right, and good answers students write for each other get lost in group chats. Sutro connects the two:

1. **Ask** searches the library and answers with numbered citations. Click one to see the exact passage.
2. If nothing matches, it **refuses to guess** and shows similar open questions, or lets you post yours.
3. Students answer. **Accepting an answer adds it to the library**, puts a book in that topic's empty slot, and notifies everyone who was waiting.

The home page shelf is live data: each book is a topic, its height is the number of sources, and dashed slots are topics with none.

## How Ask works

```
question
  ├─ keyword search (BM25, English + Bangla + Banglish stop words)
  ├─ vector search  (embeddings; Atlas $vectorSearch, or cosine in Node)
  └─ merged with reciprocal rank fusion
        │
        ├─ confidence gate: does any passage cover enough of the question?
        │     no  → "not in the library" + similar questions
        ▼
     language model, given only the numbered passages
        │
        └─ citations checked in code: invented numbers are removed,
           and an answer with no valid citation is rejected
```

Decisions worth asking about:

| Decision | Reason |
|---|---|
| Two searches, merged by rank | Keywords catch exact terms (`/26`, `BCNF`), embeddings catch paraphrases. Their scores have no common scale, so only ranks are combined. |
| A coverage score as the gate | BM25 has no fixed range. Coverage is the share of the question's information (by IDF) that a passage contains, so one threshold works for any question. |
| Only accepted answers are evidence | Otherwise one wrong post would be repeated by the AI. |
| Works with no AI key | It quotes the best sentences instead. The same path takes over if the provider fails or the daily limit is reached. |
| Backup models | Free models are often overloaded. A 503 or 429 moves to the next model before any text is shown. |
| Rate limits stored in MongoDB | Serverless instances don't share memory. |

Measure it with `npm run eval --prefix backend`, which runs 20 questions the sample library can answer and 12 it can't. In keyword-only mode it cites the right topic for 19 of 20 and stays quiet for 12 of 12. The set is small and written for the sample data, so treat it as a regression check, not a benchmark.

## Keeping bad content out

Every new source, question and answer is checked by the AI before others rely on it.

| Verdict | What happens |
|---|---|
| Fine | Posted. A source can be cited straight away. |
| Factually wrong or off topic | A source is held for a moderator. An answer is posted with the AI's doubt shown, and only a moderator can accept it. |
| Spam or abuse | Refused. |
| Check unavailable | A source is held. Questions and answers are posted, since an answer still needs accepting. |

The AI never has the last word: moderators can overrule it. With no AI key, the check is skipped. The public demo account can only change posts from the last hour, so visitors can't delete the sample content.

## Stack

React, Vite, Express, MongoDB (the only database: content, search passages, vectors, images, rate limits).
## Run it locally

Needs Node 22 and a MongoDB (local or Atlas).

```bash
npm run setup
cp backend/.env.example backend/.env    # set MONGODB_URI if it isn't local
npm run seed                            # prints the demo password
npm run dev:api                         # terminal 1
npm run dev:web                         # terminal 2, then open http://localhost:5173
```

`npm test` runs the API tests against `mongodb://127.0.0.1:27017/sutro_test` (it wipes that database; override with `MONGODB_URI_TEST`).

## Known limits

- Ask reads the notes students write about a source, not the linked page itself.
- The AI check judges the notes, not the page behind the link, and it can miss mistakes.
- Keyword-only mode handles Bangla and Banglish questions only when they contain the English term. Embeddings remove most of that limit.

## Background

Sutro began as a rewrite of a university course project. Ask, the gap loop, sessions and permissions, moderation, tests and the interface are new.