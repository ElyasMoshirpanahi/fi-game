# Content brief: v3 book files (Sections of Circles of Lessons)

For content agents writing `content/books/v3/<id>.json`. Read GLOSSARY.md (Section, Circle, Lesson, Point, Check, Fare) and docs/adr/0010-lessons-loaded-on-demand.md first. The two pilots `content/books/v3/b04.json` (low tier) and, once present, `content/books/v3/b01.json` (high tier) show the exact shape; match them.

## Inputs

- The book's existing content: `content/books/<id>.json` and `content/books/<id>-apply.json`. Reuse those Cards inside the new Lessons (new ids; light edits allowed).
- Copy `title`, `author`, `year`, `stage`, `must`, `why`, `badge` exactly from `content/books/<id>.json`. Set `tier` as given in your task.

## Shape

```json
{ "id": "b05", "title": "...", "author": {"en": "...", "fa": "..."}, "year": 2011, "stage": 1, "must": false,
  "why": {"en": "...", "fa": "..."}, "badge": {"en": "...", "fa": "..."}, "tier": "low",
  "circles": [
    { "id": "b05c1", "title": {"en": "...", "fa": "..."},
      "lessons": [
        { "id": "b05c1l1", "title": {"en": "...", "fa": "..."}, "minutes": 12,
          "items": [
            {"kind": "card", "id": "b05c1l1p1", "frame": true, "text": {"en": "...", "fa": "..."}},
            {"kind": "card", "id": "b05c1l1p2", "text": {"en": "...", "fa": "..."}},
            {"kind": "check", "id": "b05c1l1k1", "type": "tap", "source": "b05c1l1p2", "prompt": {"en": "...", "fa": "..."},
             "options": [{"en": "...", "fa": "..."}, {"en": "...", "fa": "..."}, {"en": "...", "fa": "..."}], "answer": 0}
          ] } ] } ] }
```

## Sizing (decisions 31 and 35)

| tier | Circles | Lessons per Circle | Points per Lesson |
|------|---------|--------------------|-------------------|
| high | exactly 3 | 4 (3 to 5 allowed) | 10 to 15, 12 typical |
| mid  | exactly 2 | 4 (3 to 5 allowed) | 10 to 15, 12 typical |
| low  | exactly 1 | 3 (3 to 5 allowed) | 10 to 15, 12 typical |

The 20/80 rule: the Circles cover the 20 percent of the book that carries 80 percent of its value. Name each Circle for a theme and each Lesson for the idea or chapters it distils. `minutes` is about one per Point.

## Rules the validator enforces

- The first Point of every Lesson has `"frame": true` and says what part of the book this Lesson distils and why it matters to the player.
- A Check after every 2 to 3 Points: never more than 3 Points in a row without a Check; total Checks between floor(points/3) and ceil(points/2).
- At least one tap and one true/false Check per Lesson; `order` Checks only for real sequences.
- A Check's `source` Card comes before it in the same Lesson.
- Fairness: for a tap Check, every word of 4+ letters in the correct option's English text appears (same first 4 letters) in the source Card's English text; same for every option of an order Check.
- Wrong options plausible but clearly wrong; never trick questions.
- Cards at most 2 sentences and 220 English characters.
- Every string has non-empty `en` and `fa`. Natural Farsi, Persian digits in Farsi, Latin script for the title, author names and technical terms (ETF, DCF, cap table, MVP).
- Ids: Circles `<id>c1..`, Lessons `<id>c1l1..`, Points `<id>c1l1p1..`, Checks `<id>c1l1k1..`.

## The player

A software engineer or CTO with Iranian citizenship, about €40k capital, moving to the Netherlands (BSN, then a broker such as Interactive Brokers or DEGIRO). The roadmap: wealth is built by ownership (startup equity with a written cap table and vesting, a small AI product people pay for, first goal €100 of ownership income) and kept with index investing (core-satellite, 80 percent index ETFs such as VWCE / IWDA); target capital 25 times annual expenses; 1 hour of reading a day, a decision journal, a quarterly net-worth log, a mentor, sleep. Use this in framing Points and in a few applied Points per Circle; most Points teach the book. The player context is for framing only: describe what the roadmap or the book says, never tell the player what to buy, hold, sell or keep doing with a named product (added after the Lessons review).

## Accuracy and tone

Be accurate to the book: real chapter ideas, real examples, real names. Do not invent claims the book does not make. Educational, second person where applied, never personalised investment advice ("buy X now").

## The player's own values: the `mine` field and the `own` widget (issue #49)

Where the book asks the reader to work with their own figure, a Lesson can use the player's own values. Only two values exist: `capital` and `expenses` (yearly spending). Add no new saved value.

- The `own` widget asks for them. Put it right after the Card that sets the exercise: `{"kind": "widget", "id": "<lesson id>w1", "widget": "own", "asks": ["capital", "expenses"], "title": {"en": "Your own numbers", "fa": "عددهای خودت"}}`. `asks` lists only `capital` and `expenses`.
- A Card may carry `mine`, an `{en, fa}` line shown under its text once the player has given the values it names. Placeholders, filled by `ownFacts()` in `index.html`: `{capital}`, `{expenses}`, `{low}` and `{high}` (5 and 8 percent of capital), `{feeGap}` (1.3 percent of capital), `{target}` (25 times expenses), `{reserve}` (three months of expenses), `{months}` (how many months the capital lasts), `{income4}` (a month's income at 4 percent), `{thirdOff}` (a third of capital), `{fall30}` (30 percent of capital), `{onePct}` (1 percent of capital), `{tenPct}` (10 percent of capital), `{monthSpend}` (a month of expenses), `{sixMonths}` (six months of expenses). The line is hidden while one of its values is missing, so the Card's `text` must stand on its own.
- Checks never use the player's own values (owner decision); a Check's correct option stays worded in its source Card's `text`.
- If nothing in the book fits capital or yearly spending, add neither, and say so in the PR.

## Adding a book after b28

The 28 books of the source roadmap are `b01` to `b28`. A book the owner approves later is an Added book (GLOSSARY.md) and takes the next free id.

1. Write `content/books/v3/<id>.json` as above, with `"must": false`, and the base file `content/books/<id>.json` with the same `id`, `title`, `author`, `year`, `stage`, `must`, `why`, `badge` and `"items": []`.
2. Check its listed Cards as `docs/verification-brief.md` says: add `"<id>": [...]` to `docs/verification/listed.json` and write `docs/verification/<id>.json`.
3. Add the id to `ADDED_BOOKS` in `test/helpers.mjs`. That is the one list of owner-approved additions; no test pins a count of books.
4. Its place: with no rule, the book follows the standard order (after the ten Reading Order books, by stage, Must-reads first, then by id). To put it right after a named book, add `<id>: '<anchor id>'` to `placeAfter` in the content block of `index.html`. Never add it to `readingOrder`: that list is the source's ten and is pinned by a test.
5. Run `node scripts/validate-book-v3.mjs content/books/v3/<id>.json`, then `node scripts/build-manifest.mjs`, then `npm test`.

## Validate and report

Run `node scripts/validate-book-v3.mjs content/books/v3/<id>.json` from the repo root and fix until it prints OK. Do not touch any other file. Reply with one line: id, circles, lessons, points, validator result, file size in KB.
