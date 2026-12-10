import { describe, it, expect, beforeAll } from 'vitest';
import { loadModules } from './load.mjs';
import { reducer } from './helpers.mjs';
import fs from 'node:fs';

// Issue #49: the player's own values. A Lesson asks for a value where its source asks the reader to work with their own
// figure. The value is saved with the rest of the progress and shown next to the example figures.
let FI, R, E, root;
const html = (s) => { FI.render.render(root, s, FI.content); return root.innerHTML; };
const set = (s, key, value) => R(s, { type: 'SET_MINE', value: { key, value } });

beforeAll(() => {
  globalThis.document = { documentElement: { lang: '', dir: '' } };
  globalThis.CSS = { escape: (x) => x };
  FI = loadModules(['content', 'engine', 'store', 'render']);
  E = FI.engine; R = reducer(E, FI.content);
  root = { innerHTML: '', querySelector: () => null, querySelectorAll: () => [] };
});

const atOwn = () => {
  let s = R(E.initial(), { type: 'OPEN_STATION', value: 's1' });
  let guard = 60;
  while (!(s.phase === 'widget' && FI.content.item('s1', s.current).widget === 'own') && guard-- > 0) {
    const k = FI.content.item('s1', s.current);
    s = R(s, s.phase === 'check' ? { type: 'ANSWER', value: k.answer } : { type: 'CONTINUE' });
  }
  return s;
};

describe('Holding the values', () => {
  it('starts empty and is saved with the progress', () => {
    expect(E.initial().mine).toEqual({});
    expect(E.DURABLE).toContain('mine');
  });

  it('keeps money as a whole number and a name as text', () => {
    let s = set(E.initial(), 'expenses', '30000');
    s = set(s, 'capital', 12500.4);
    s = set(s, 'name', '  Sam  ');
    expect(s.mine).toEqual({ expenses: 30000, capital: 12500, name: 'Sam' });
  });

  it('forgets a key when the field is emptied', () => {
    let s = set(set(E.initial(), 'capital', '9000'), 'name', 'Sam');
    s = set(set(s, 'capital', ''), 'name', '   ');
    expect(s.mine).toEqual({});
  });

  it('refuses an unknown key, a negative amount, a huge amount and text for money', () => {
    let s = set(E.initial(), 'salary', '10');
    s = set(s, 'capital', -5);
    s = set(s, 'expenses', 1e13);
    s = set(s, 'capital', 'lots');
    s = set(s, 'fuMoney', 9000); // dropped: the F-You number is the months the capital covers
    expect(s.mine).toEqual({});
  });

  it('cuts a name at 40 characters', () => {
    expect(set(E.initial(), 'name', 'x'.repeat(90)).mine.name.length).toBe(40);
  });

  it('a save with the values in it loads, and a broken value is refused', () => {
    expect(E.badKeys({ ...E.initial(), mine: { capital: 5000, name: 'Sam' } })).not.toContain('mine');
    expect(E.badKeys({ ...E.initial(), mine: { capital: '5000' } })).toContain('mine');
    expect(E.badKeys({ ...E.initial(), mine: { other: 1 } })).toContain('mine');
  });

  it('a save from the first release, which held an F-You Money amount, loads without it', () => {
    const old = { ...E.initial(), mine: { capital: 5000, fuMoney: 9000 } };
    expect(E.badKeys(old)).not.toContain('mine');
    expect(R(E.initial(), { type: 'HYDRATE', value: old }).mine).toEqual({ capital: 5000 });
  });
});

describe('What follows from them', () => {
  it('gives 25 times the yearly spending, the yearly return range and the months covered', () => {
    const f = E.ownFacts({ mine: { capital: 40000, expenses: 24000 } });
    expect(f).toMatchObject({ target: 600000, low: 2000, high: 3200, months: 20, feeGap: 520, reserve: 6000 });
  });

  it('leaves out what cannot be worked out', () => {
    expect(E.ownFacts({ mine: { capital: 40000 } }).months).toBe(undefined);
    expect(E.ownFacts({ mine: { capital: 40000, expenses: 0 } }).months).toBe(undefined);
    expect(E.ownFacts({ mine: {} })).toEqual({});
  });
});

describe('What the player sees', () => {
  it('the first Lesson asks for yearly spending and capital, and Continue skips it', () => {
    let s = atOwn();
    const out = html(s);
    expect(out).toContain('data-mine="expenses"');
    expect(out).toContain('data-mine="capital"');
    expect(out).not.toContain('data-mine="name"');
    s = R(s, { type: 'CONTINUE' });
    expect(FI.content.item('s1', s.current).widget).toBe('sliders');
    expect(s.mine).toEqual({});
  });

  it('shows the player their own number once the spending is given', () => {
    const out = html(set(atOwn(), 'expenses', '24000'));
    expect(out).toContain('data-own-out="expenses">€24,000<');
    expect(out).toContain(`value="${E.mineStop('expenses', 24000)}"`);
    expect(out).toContain('€600,000');
  });

  it('a Card shows its own line only when every value it needs is held', () => {
    const open = (mine) => html({ ...R(E.initial(), { type: 'OPEN_STATION', value: 's1' }), mine });
    expect(open({})).not.toContain('class="ownline"');
    const out = open({ capital: 10000 });
    expect(out).toContain('class="ownline"');
    expect(out).toContain('€10,000 at 5 to 8 percent is about €500 to €800 a year.');
  });

  it('a name with markup in it is shown as text', () => {
    const out = html({ ...E.initial(), mine: { name: '<b>x</b>' } }); // the onboarding questions hold the name
    expect(out).toContain('value="&lt;b&gt;x&lt;/b&gt;"');
    expect(out).not.toContain('<b>x</b>');
  });

  it('the Profile does not hold the values: they are asked inside a Lesson', () => {
    const out = html({ ...R(E.initial(), { type: 'OPEN_PROFILE' }), mine: { capital: 5000 } });
    expect(out).not.toContain('data-widget="own"');
    expect(out).not.toContain('data-mine="capital"');
  });
});

describe('Setting a value on the slider', () => {
  it('the stops are round figures from zero to the top, finer where amounts are small', () => {
    const l = E.mineLadder('expenses');
    expect(l[0]).toBe(0);
    expect(l[l.length - 1]).toBe(200000);
    expect(l.slice(0, 4)).toEqual([0, 500, 1000, 1500]);
    expect(l.includes(24000) && l.includes(55000) && l.includes(150000)).toBe(true);
    expect(E.mineLadder('capital')[E.mineLadder('capital').length - 1]).toBe(2000000);
    expect(l.every((v, i) => i === 0 || v > l[i - 1])).toBe(true);
  });

  it('an untouched slider rests at a starting place and holds no value', () => {
    const out = html(atOwn());
    expect(out).toContain(`data-mine="expenses" min="0" max="${E.mineLadder('expenses').length - 1}" step="1" value="${E.mineStop('expenses', E.MINE_START.expenses)}"`);
    expect(out).toContain('Drag to set');
    expect(out).not.toContain('Clear');
  });

  it('the two buttons move one stop; the first tap takes the starting place', () => {
    const step = (s, dir) => R(s, { type: 'STEP_MINE', value: { key: 'expenses', dir } });
    let s = step(atOwn(), 1);
    expect(s.mine.expenses).toBe(E.MINE_START.expenses);
    s = step(s, 1);
    expect(s.mine.expenses).toBe(25000);
    s = step(step(s, -1), -1);
    expect(s.mine.expenses).toBe(23000);
    expect(step({ ...s, mine: { expenses: 0 } }, -1).mine.expenses).toBe(0);
    expect(step({ ...s, mine: { expenses: 200000 } }, 1).mine.expenses).toBe(200000);
    expect(R(s, { type: 'STEP_MINE', value: { key: 'name', dir: 1 } }).mine).toEqual(s.mine);
  });

  it('a held value can be cleared from the step', () => {
    const s = set(atOwn(), 'expenses', 24000);
    expect(html(s)).toContain('Clear');
    expect(set(s, 'expenses', '').mine).toEqual({});
  });
});

describe('The F-You Money Lesson', () => {
  const book = JSON.parse(fs.readFileSync(new URL('../content/books/v3/b02.json', import.meta.url), 'utf8'));
  const items = book.circles[0].lessons[2].items;

  it('asks for the F-You number right after the Card that tells the reader to write it down', () => {
    const at = items.findIndex((i) => i.id === 'b02c1l3p12');
    expect(items[at + 1]).toMatchObject({ kind: 'widget', widget: 'own', asks: ['capital', 'expenses'] });
  });

  it('every key any book item asks for or fills is a known one, and every own-values step has a title', () => {
    const facts = Object.keys(E.ownFacts({ mine: { name: 'a', capital: 1, expenses: 1 } }));
    const dir = new URL('../content/books/v3/', import.meta.url);
    let seen = 0;
    for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.json'))) {
      const bk = JSON.parse(fs.readFileSync(new URL(file, dir), 'utf8'));
      for (const it of bk.circles.flatMap((c) => c.lessons.flatMap((l) => l.items))) {
        if (it.widget === 'own') { seen += 1; expect(it.title && it.title.en && it.title.fa, it.id).toBeTruthy(); }
        for (const k of it.asks || []) expect(E.MINE[k], it.id).toBe('money');
        for (const lang of ['en', 'fa']) if (it.mine) { seen += 1; for (const m of it.mine[lang].matchAll(/\{(\w+)\}/g)) expect(facts, it.id).toContain(m[1]); }
        if (it.mine) expect([...it.mine.en.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort(), it.id).toEqual([...it.mine.fa.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort());
      }
    }
    expect(seen).toBeGreaterThan(10);
  });
});
