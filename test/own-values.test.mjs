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
    let s = set(set(E.initial(), 'fuMoney', '9000'), 'name', 'Sam');
    s = set(set(s, 'fuMoney', ''), 'name', '   ');
    expect(s.mine).toEqual({});
  });

  it('refuses an unknown key, a negative amount, a huge amount and text for money', () => {
    let s = set(E.initial(), 'salary', '10');
    s = set(s, 'capital', -5);
    s = set(s, 'expenses', 1e13);
    s = set(s, 'fuMoney', 'lots');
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
});

describe('What follows from them', () => {
  it('gives 25 times the yearly spending, the yearly return range and the months covered', () => {
    const f = E.ownFacts({ mine: { capital: 40000, expenses: 24000 } });
    expect(f).toMatchObject({ target: 600000, low: 2000, high: 3200, months: 20 });
  });

  it('leaves out what cannot be worked out', () => {
    expect(E.ownFacts({ mine: { capital: 40000 } }).months).toBe(undefined);
    expect(E.ownFacts({ mine: { capital: 40000, expenses: 0 } }).months).toBe(undefined);
    expect(E.ownFacts({ mine: {} })).toEqual({});
  });
});

describe('What the player sees', () => {
  const atOwn = () => {
    let s = R(E.initial(), { type: 'OPEN_STATION', value: 's1' });
    let guard = 60;
    while (!(s.phase === 'widget' && FI.content.item('s1', s.current).widget === 'own') && guard-- > 0) {
      const k = FI.content.item('s1', s.current);
      s = R(s, s.phase === 'check' ? { type: 'ANSWER', value: k.answer } : { type: 'CONTINUE' });
    }
    return s;
  };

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
    expect(out).toContain('value="24000"');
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
    const s = { ...R(E.initial(), { type: 'OPEN_PROFILE' }), mine: { name: '<b>x</b>' } };
    const out = html(s);
    expect(out).toContain('value="&lt;b&gt;x&lt;/b&gt;"');
    expect(out).not.toContain('<b>x</b>');
  });

  it('the Profile holds every value', () => {
    const out = html(R(E.initial(), { type: 'OPEN_PROFILE' }));
    for (const k of Object.keys(E.MINE)) expect(out).toContain(`data-mine="${k}"`);
  });
});

describe('The F-You Money Lesson', () => {
  const book = JSON.parse(fs.readFileSync(new URL('../content/books/v3/b02.json', import.meta.url), 'utf8'));
  const items = book.circles[0].lessons[2].items;

  it('asks for the F-You number right after the Card that tells the reader to write it down', () => {
    const at = items.findIndex((i) => i.id === 'b02c1l3p12');
    expect(items[at + 1]).toMatchObject({ kind: 'widget', widget: 'own', asks: ['fuMoney', 'expenses', 'capital'] });
  });

  it('every key a book item asks for or fills is a known one', () => {
    const facts = Object.keys(E.ownFacts({ mine: { name: 'a', capital: 1, expenses: 1, fuMoney: 1 } }));
    for (const it of items) {
      for (const k of it.asks || []) expect(Object.keys(E.MINE)).toContain(k);
      for (const text of Object.values(it.mine || {})) for (const m of text.matchAll(/\{(\w+)\}/g)) expect(facts).toContain(m[1]);
    }
  });
});
