import { describe, it, expect, beforeAll } from 'vitest';
import { loadModules } from './load.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { reducer, fakeStorage } from './helpers.mjs';
import { checkShape, buildsOk, bareModelCards, checkWording } from '../scripts/validate-book-v3.mjs';

// Issue #46: every Station of the first Section (s1 to s6) has Checks of the six new kinds.
// Counts across the Section: at least 3 Guess, 3 Sort, 4 Sure, 2 Tweak, 2 Draw; at most 1 Build a Station, 2 in all.
const here = path.dirname(fileURLToPath(import.meta.url));
let FI, E, C, R;
beforeAll(() => {
  FI = loadModules(['content', 'engine', 'store']);
  E = FI.engine; C = FI.content; R = reducer(E, C);
});

const FIRST = ['s1', 's2', 's3', 's4', 's5', 's6'];
const checks = (id) => C.station(id).items.filter((i) => i.kind === 'check');
const NEW_KINDS = ['guess', 'sort', 'tweak', 'draw', 'build'];
const isNew = (k) => NEW_KINDS.includes(k.type) || k.sure === true;
const PLAIN = ['tap', 'tf', 'order'];
const kind = (k) => (k.sure ? 'sure' : k.type);
const count = (list, what) => list.filter((k) => kind(k) === what || (what !== 'sure' && k.type === what && !k.sure)).length;

// The items each Station gets in this task, in order, after every older item (a saved place keeps pointing at the same item).
const ADDED = {
  s2: ['s2c16', 's2k11', 's2k12'],
  s3: ['s3k6'],
  s5: ['s5c4', 's5k5', 's5k6', 's5c5', 's5k7', 's5k8'],
  s6: ['s6k5'],
};
const SURE_NOW = ['s1k3', 's2k8', 's3k3', 's4k2', 's6k3'];
// Two plain Checks became Sorts in place: same id, same place, same Card. Fewer new Checks keep the Basics' Coin pay near
// what it was, so the Machine tuning rule (test/machine.test.mjs) still holds.
const CONVERTED = { s3k5: ['s3', 9, 's3c5'], s4k3: ['s4', 6, 's4c3'] }; // s4k3 is at index 6 since issue #65 put the widget s4w2 before it

describe('The first Section has Checks of every new kind', () => {
  it('is the Basics Section, s1 to s6', () => {
    expect(C.sections[0].runs).toEqual(FIRST);
  });

  it('counts per kind across the Section', () => {
    const all = FIRST.flatMap(checks);
    expect(count(all, 'guess')).toBeGreaterThanOrEqual(3);
    expect(count(all, 'sort')).toBeGreaterThanOrEqual(3);
    expect(all.filter((k) => k.sure).length).toBeGreaterThanOrEqual(4);
    expect(count(all, 'tweak')).toBeGreaterThanOrEqual(2);
    expect(count(all, 'draw')).toBeGreaterThanOrEqual(2);
    expect(count(all, 'build')).toBe(2);
    for (const id of FIRST) expect(buildsOk(checks(id)), id).toBe(true);
  });

  it('every Station s1 to s6 has 2 or more Checks of a new kind, and at least 2 plain Checks for the Fare', () => {
    for (const id of FIRST) {
      expect(checks(id).filter(isNew).length, id).toBeGreaterThanOrEqual(2);
      expect(checks(id).filter((k) => PLAIN.includes(k.type)).length, id).toBeGreaterThanOrEqual(2);
    }
  });

  it('the Sure mark stands on these true/false Checks', () => {
    const marked = FIRST.flatMap(checks).filter((k) => k.sure).map((k) => k.id);
    expect(marked).toEqual(SURE_NOW);
  });

  it('s3k5 and s4k3 are Sorts now, in the same place and on the same Card', () => {
    for (const [id, [st, at, card]] of Object.entries(CONVERTED)) {
      expect(C.station(st).items[at]).toMatchObject({ id, type: 'sort', source: card });
    }
  });

  it('the new items come after every older item of their Station', () => {
    for (const [id, ids] of Object.entries(ADDED)) expect(C.station(id).items.map((i) => i.id).slice(-ids.length), id).toEqual(ids);
  });

  it('every Check has a good shape, its source Card before it, a Fare wording where one is asked, and a plain Check on every Model Card', () => {
    for (const id of FIRST) {
      const items = C.station(id).items;
      for (const k of checks(id)) {
        expect(checkShape(k), `${id}/${k.id}`).toEqual([]);
        const src = items.findIndex((i) => i.id === k.source && i.kind === 'card');
        expect(src, `${id}/${k.id} source`).toBeGreaterThanOrEqual(0);
        expect(src, `${id}/${k.id} source first`).toBeLessThan(items.findIndex((i) => i.id === k.id));
      }
      expect(checkWording(checks(id), id, [])).toEqual([]);
      expect(bareModelCards(checks(id)), id).toEqual([]);
    }
  });

  it('every new Card is an addition with a citation', () => {
    for (const id of ['s2c16', 's5c4', 's5c5']) {
      const c = FIRST.map((s) => C.item(s, id)).find(Boolean);
      expect(c.addition, id).toBe(true);
      expect(c.cite, id).toBeTruthy();
    }
  });
});

describe('The numbers are the Models’ own', () => {
  const end = (monthly, years, rate) => E.runModel('compound', { monthly, years, rate }).end;

  it('s2k11 Tweak: a 1 percent fee every year costs more than paying in €20 less a month', () => {
    const k = C.item('s2', 's2k11');
    expect(k.type).toBe('tweak');
    expect(Math.round(end(200, 30, 5) / 1000)).toBe(166);
    expect(Math.round(end(200, 30, 4) / 1000)).toBe(139);
    expect(Math.round(end(180, 30, 5) / 1000)).toBe(150);
    expect(end(200, 30, 4)).toBeLessThan(end(180, 30, 5));
    expect(k.answer).toBe(0);
    expect(k.unit.en).toBe('€{n}'); // the Model view shows its totals in k.unit, else in the first input's unit: here the rate, in percent
    const [rate, monthly] = k.inputs;
    expect([rate.key, rate.min <= 4, rate.start, monthly.key, monthly.min <= 180, monthly.start]).toEqual(['rate', true, 5, 'monthly', true, 200]);
    const card = C.item('s2', 's2c16').text.en;
    for (const n of ['€166k', '€139k', '€150k']) expect(card).toContain(n);
    expect(Math.round((end(200, 30, 5) - end(200, 30, 4)) / 1000)).toBe(28);
    expect(Math.round((end(200, 30, 5) - end(180, 30, 5)) / 1000)).toBe(17);
    for (const n of ['€28k', '€17k', '€139k', '€150k']) expect(k.explain.en).toContain(n);
  });

  it('s5k5 Build: €350 a month invested, 70 percent of €500, is the least that reaches €54,000 in 10 years', () => {
    const k = C.item('s5', 's5k5');
    expect(k.type).toBe('build');
    expect(E.judge(k, k.start)).toBe(false);
    expect(E.judge(k, { cash: 150, invest: 350 })).toBe(true);
    expect(E.judge(k, { cash: 200, invest: 300 })).toBe(false);
    expect(E.judge(k, k.answer)).toBe(true);
    expect(350 / (k.income - k.floor)).toBe(0.7);
    expect(C.item('s5', 's5c4').text.en).toContain('€54k');
  });

  it('s5k7 Draw: €100 a month for 10 years ends near €15.5k, €12k of it paid in', () => {
    const k = C.item('s5', 's5k7');
    expect(k.type).toBe('draw');
    expect(k.answer).toEqual([0, 2519, 5301, 8376, 11774, 15528]);
    expect(k.answer[k.answer.length - 1]).toBeLessThanOrEqual(k.max);
    expect(C.item('s5', 's5c5').text.en).toContain('€15.5k');
    expect(C.item('s5', 's5c5').text.en).toContain('€12k');
  });

  it('the Guesses: 97 of 100 day traders lost money, and ten books at 2 a month take 5 months', () => {
    expect(C.item('s3', 's3k6')).toMatchObject({ type: 'guess', answer: 97 });
    expect(C.item('s3', 's3c4').text.en).toContain('97 percent');
    expect(C.item('s6', 's6k5')).toMatchObject({ type: 'guess', answer: 5 });
    const listed = ['s6c3', 's6c4'].flatMap((id) => C.item('s6', id).text.en.match(/\b\d+ (?=[A-Z])/g)).length;
    expect(listed).toBe(10);
    expect(C.readingOrder.length).toBe(10);
    expect(listed / 2).toBe(C.item('s6', 's6k5').answer); // 2 books a month (s6c2)
  });
});

describe('Every Station s1 to s6 plays to the end', () => {
  const answer = (s, k) => (k.type === 'sort' ? R(s, ...k.items.map((i) => ({ type: 'SORT_DROP', value: { item: i.id, bucket: i.bucket } })))
    : R(s, ...(k.sure && s.phase === 'check' && s.sure === null ? [{ type: 'SURE', value: true }] : []), { type: 'ANSWER', value: k.answer, at: 2000 }));

  for (const id of FIRST) {
    it(`${id}: every Check answered right passes the Fare with no Heart lost`, () => {
      let s = R(E.initial(), { type: 'TICK', value: 100, roll: 0 }, { type: 'ONBOARD_DONE' }, { type: 'OPEN_STATION', value: id, at: 1000 });
      const seen = new Set();
      let guard = 400;
      while (s.phase !== 'fare-passed' && guard-- > 0) {
        if (s.phase === 'check' || s.phase === 'fare') { const k = C.item(id, s.current); seen.add(k.id); s = answer(s, k); } else s = R(s, { type: 'CONTINUE' });
      }
      expect(s.phase).toBe('fare-passed');
      expect(s.hearts.n).toBe(5);
      for (const k of checks(id)) expect(seen.has(k.id), `${id}/${k.id} asked`).toBe(true);
    });
  }
});

describe('A save from before issue #46', () => {
  it('loads without loss; Deck entries that hold the old true/false s3k5 and Tap-one s4k3 are asked as the Sorts in Review', () => {
    const before = JSON.parse(fs.readFileSync(path.join(here, 'fixtures', 'save-before-b29.json'), 'utf8'));
    const entry = (st, card, check) => ({ stationId: st, cardId: card, text: C.item(st, card).text, check, box: 1, due: 1, missed: false, marked: false });
    before.deck.s3c5 = entry('s3', 's3c5', { id: 's3k5', type: 'tf', prompt: { en: 'According to the roadmap, trading is how wealth is made permanent.', fa: 'طبق نقشه راه، ترید راه دائمی کردن ثروت است.' }, options: null, answer: false });
    before.deck.s4c3 = entry('s4', 's4c3', { id: 's4k3', type: 'tap', prompt: { en: 'What gets recorded every 3 months?', fa: 'هر ۳ ماه چه چیزی ثبت می‌شود؟' }, options: [{ en: 'Net worth and returns', fa: 'دارایی خالص و بازده' }, { en: 'Every trade you made', fa: 'تک‌تک معامله‌هایت' }, { en: 'Only monthly salary', fa: 'فقط حقوق ماهانه‌ات' }], answer: 0 });
    before.run = { stationId: 's3', pos: 9 };
    const storage = fakeStorage();
    storage.setItem('fi-roadmap-v1', JSON.stringify(before));
    let s = E.reduce(E.initial(), { type: 'HYDRATE', value: FI.store.load(storage) }, C);
    for (const key of ['lit', 'farePassed', 'coins', 'awarded', 'rings', 'streak', 'machine']) expect(s[key], key).toEqual(before[key]);
    expect(s.run).toMatchObject(before.run);
    expect(Object.keys(s.deck).sort()).toEqual(Object.keys(before.deck).sort());
    expect(s.deck.s3c5.check.type).toBe('tf'); // kept as saved until Review opens
    expect(C.station('s3').items[s.run.pos].id).toBe('s3k5'); // a saved place points at the same item
    s = R(s, { type: 'OPEN_REVIEW' });
    expect(s.deck.s3c5.check).toMatchObject({ id: 's3k5', type: 'sort' });
    expect(s.deck.s4c3.check).toMatchObject({ id: 's4k3', type: 'sort' });
  });
});
