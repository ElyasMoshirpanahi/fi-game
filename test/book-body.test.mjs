import { describe, it, expect, beforeAll } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadModules } from './load.mjs';
import { reducer, fakeStorage, ADDED_BOOKS } from './helpers.mjs';
import { validateBook, STAGES } from '../scripts/validate-book-v3.mjs';

// Issue #62: a new topic "Body and mind" (stage 7) with Built From Broken (b32). Picked in onboarding it comes first;
// otherwise b32 is the last book on the Path. Inside its Lessons the bottom line says the content is not medical advice.
const here = path.dirname(fileURLToPath(import.meta.url));
const book = (id) => JSON.parse(fs.readFileSync(path.join(here, '..', 'content', 'books', 'v3', `${id}.json`), 'utf8'));
const bookIds = (secs) => secs.filter((x) => x.kind === 'book').map((x) => x.bookId);
let FI, E, R, root;
const say = (level, likes) => ({ ...E.initial(), onboard: { done: true, level, likes } });
const html = (s) => { FI.render.render(root, s, FI.content); return root.innerHTML; };
const footer = (s) => html(s).match(/<footer class="disc">[\s\S]*?<\/footer>/)[0];
const HEALTH = { en: 'Educational, not medical advice', fa: 'آموزشی است، نه توصیه پزشکی' };
const MONEY = { en: 'Educational, not investment advice', fa: 'آموزشی است، نه توصیه خرید' };

beforeAll(() => {
  globalThis.document = { documentElement: { lang: '', dir: '' } };
  globalThis.CSS = { escape: (x) => x };
  FI = loadModules(['content', 'engine', 'store', 'render']);
  E = FI.engine; R = reducer(E, FI.content);
  root = { innerHTML: '', querySelector: () => null, querySelectorAll: () => [] };
  FI.content.registerBook(book('b32'));
  FI.content.registerBook(book('b31'));
});

describe('The topic "Body and mind"', () => {
  it('is stage 7, a sixth onboarding topic, and no experience level covers it', () => {
    expect(E.TOPICS[7]).toBe('body');
    expect(Object.values(E.TOPICS)).toHaveLength(6);
    for (const stages of Object.values(E.KNOWN)) expect(stages).not.toContain(7);
  });

  it('has a label in English and Persian', () => {
    expect(FI.content.ui.en.onbT_body).toBe('Body and mind');
    expect(FI.content.ui.fa.onbT_body).toBe('بدن و ذهن');
  });

  it('a save that picked it loads; a tap picks it', () => {
    expect(E.badKeys(say('new', ['body']))).not.toContain('onboard');
    expect(R(E.initial(), { type: 'ONBOARD_LIKE', value: 'body' }).onboard.likes).toEqual(['body']);
  });

  it('the onboarding screen lists six topics, "Body and mind" among them', () => {
    const s = E.initial();
    const out = html(s);
    expect((out.match(/ONBOARD_LIKE/g) || []).length).toBe(Object.keys(E.TOPICS).length);
    expect(out).toContain('Body and mind');
    expect(html({ ...s, mode: 'FA' })).toContain('بدن و ذهن');
  });

  it('the Library filter offers stage 7', () => {
    const out = html({ ...say(null, []), screen: 'tools', stationId: 's6' });
    expect(out).toContain('&quot;UI_STAGE&quot;,&quot;value&quot;:&quot;7&quot;');
  });

  it('the validator and the Library know the same stages as the onboarding topics', () => {
    expect(STAGES).toEqual(Object.keys(E.TOPICS).map(Number));
  });

  it('the validator takes stage 7', () => {
    const errs = [];
    validateBook(book('b32'), errs);
    expect(errs).toEqual([]);
  });
});

describe('Built From Broken on the Path', () => {
  it('is an added book, stage 7, one Circle of three Lessons, low tier, not a must-read', () => {
    expect(ADDED_BOOKS).toContain('b32');
    const sec = FI.content.sectionOf('b32');
    expect(sec.stage).toBe(7);
    expect(sec.tier).toBe('low');
    expect(sec.must).toBe(false);
    expect(sec.runs).toHaveLength(3);
    const v3 = book('b32');
    expect(v3.complexity).toBe(2);
    expect(v3.circles).toHaveLength(1);
    for (const l of v3.circles[0].lessons) {
      const points = l.items.filter((i) => i.kind === 'card').length;
      expect(points, l.id).toBeGreaterThanOrEqual(11);
      expect(points, l.id).toBeLessThanOrEqual(12);
    }
  });

  it('is the last book on the standard Path', () => {
    const ids = bookIds(FI.content.sections);
    expect(ids[ids.length - 1]).toBe('b32');
    expect(bookIds(E.orderedSections(say('new', ['startup']), FI.content)).at(-1)).toBe('b32');
  });

  it('with "Body and mind" picked it is the first book after Basics', () => {
    const got = E.orderedSections(say('new', ['body']), FI.content);
    expect(got[0].kind).toBe('basics');
    expect(got[1].bookId).toBe('b32');
    const both = E.orderedSections(say('saver', ['habits', 'body']), FI.content);
    expect(bookIds(both)).toContain('b32');
    expect(bookIds(both).indexOf('b32')).toBeLessThan(bookIds(both).indexOf('b01'));
  });

  it('its first Card says pain or an injury is for a doctor or physiotherapist', () => {
    const first = book('b32').circles[0].lessons[0].items[0];
    expect(first.frame).toBe(true);
    expect(first.text.en).toMatch(/doctor/i);
    expect(first.text.en).toMatch(/physio/i);
    expect(first.text.fa).toMatch(/پزشک/);
    expect(first.text.fa).toMatch(/فیزیوتراپ/);
  });

  it('asks for no health data: no own widget, no mine line, no input in its Lessons', () => {
    const items = book('b32').circles.flatMap((c) => c.lessons.flatMap((l) => l.items));
    expect(items.some((i) => i.kind === 'widget')).toBe(false);
    expect(items.some((i) => i.mine)).toBe(false);
    for (const k of items.filter((i) => i.kind === 'check')) expect(k.type, k.id).not.toBe('guess');
  });
});

describe('Health lint: no Card of b32 gives a dose, a load or a plan', () => {
  // The stricter source rule of issue #62: no dose, load or treatment plan. Pattern-level; the facts reviewer reads the rest.
  const DOSE = /\b\d+\s*(mg|g|grams?|kg|lbs?|pounds?|iu|ml|sets?|reps?|repetitions?|seconds?|minutes?|hours?|times (a|per) (day|week))\b|\b(per|a|each) (day|week)\b.*\b(do|take|perform)\b|\b(you should|do this|take \d|try this)\b/i;
  const FA_DOSE = /[0-9۰-۹]+\s*(میلی‌گرم|گرم|کیلو|ست|تکرار|ثانیه|دقیقه|ساعت|بار در (روز|هفته))/;
  it('no Card or Check, in English or Persian, matches a dose, load or instruction pattern', () => {
    const items = book('b32').circles.flatMap((c) => c.lessons.flatMap((l) => l.items));
    const texts = (i) => [i.text, i.prompt, i.fare, ...(i.options || [])].filter(Boolean);
    const hits = items.flatMap((i) => texts(i).filter((t) => DOSE.test(t.en) || FA_DOSE.test(t.fa)).map((t) => `${i.id}: ${t.en} | ${t.fa}`));
    expect(hits, hits.join('\n')).toEqual([]);
  });
});

describe('The line at the bottom', () => {
  const inLesson = (id, mode) => ({ ...R(say(null, []), { type: 'OPEN_STATION', value: id }), mode });

  it('reads "not medical advice" inside a b32 Lesson and the investment line in a Lesson of another book', () => {
    expect(inLesson('b32c1l1', 'EN').screen).toBe('station');
    expect(inLesson('b31c1l1', 'EN').screen).toBe('station');
    const cases = { EN: ['en'], FA: ['fa'], BOTH: ['en', 'fa'] };
    for (const [mode, langs] of Object.entries(cases)) {
      const body = footer(inLesson('b32c1l2', mode));
      const other = footer(inLesson('b31c1l1', mode));
      for (const l of langs) {
        expect(body, `${mode} ${l}`).toContain(HEALTH[l]);
        expect(body, `${mode} ${l}`).not.toContain(MONEY[l]);
        expect(other, `${mode} ${l}`).toContain(MONEY[l]);
        expect(other, `${mode} ${l}`).not.toContain(HEALTH[l]);
      }
    }
  });

  it('keeps the investment line on the Path, even with b32 first', () => {
    const s = { ...say('new', ['body']), mode: 'BOTH' };
    expect(footer(s)).toContain(MONEY.en);
    expect(footer(s)).toContain(MONEY.fa);
    expect(footer(s)).not.toContain(HEALTH.en);
  });
});

describe('A save made before "Body and mind" existed', () => {
  // Written by the code of origin/main at 90c2a3e: onboarding answered (saver; habits and index) and done.
  const old = fs.readFileSync(path.join(here, 'fixtures', 'save-onboarded-before-b32.json'), 'utf8');

  it('loads its answers unchanged and does not ask again', () => {
    const storage = fakeStorage();
    storage.setItem('fi-roadmap-v1', old);
    const loaded = FI.store.load(storage);
    const s = E.reduce(E.initial(), { type: 'HYDRATE', value: loaded }, FI.content);
    expect(s.onboard).toEqual(JSON.parse(old).onboard);
    expect(s.onboard.done).toBe(true);
    expect(html(s)).not.toContain('ONBOARD_LIKE');
    const books = E.orderedSections(s, FI.content).filter((x) => x.kind === 'book');
    expect(['habits', 'index']).toContain(E.TOPICS[books[0].stage]); // the saved picks still lead
    expect(books.map((x) => x.bookId)).toContain('b32'); // not picked, so in the middle group, before the known stage 1 books
    expect(books.findIndex((x) => x.bookId === 'b32')).toBeLessThan(books.findIndex((x) => x.bookId === 'b01'));
  });
});
