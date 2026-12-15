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

// Issue #63: books 3, 4, 5, 8, 9 and 11 read through. A Card gets an own line where its source works with the
// reader's own capital or spending; books 4, 5 and 11 have none (their figures are a tenth of earnings, lab
// experiments and company valuations, none of them a value the player holds).
describe('Books 3, 4, 5, 8, 9 and 11', () => {
  const dir = new URL('../content/books/v3/', import.meta.url);
  const books = {};
  beforeAll(() => {
    for (const id of ['b03', 'b04', 'b05', 'b08', 'b09', 'b11']) {
      books[id] = JSON.parse(fs.readFileSync(new URL(id + '.json', dir), 'utf8'));
      FI.content.registerBook(books[id], id);
    }
  });
  const items = (id) => books[id].circles.flatMap((c) => c.lessons.flatMap((l) => l.items.map((i) => ({ ...i, lesson: l.id }))));
  // Walk the Lesson to the Card, then show it with the values held, in one language.
  const cardHtml = (lesson, cardId, mine, mode = 'EN') => {
    let s = R({ ...E.initial(), mode }, { type: 'OPEN_STATION', value: lesson });
    let guard = 40;
    while (s.current !== cardId && guard-- > 0) {
      const k = FI.content.item(lesson, s.current);
      s = R(s, s.phase === 'check' ? { type: 'ANSWER', value: k.answer } : { type: 'CONTINUE' });
    }
    expect(s.current, cardId).toBe(cardId);
    return html({ ...s, mine });
  };
  const line = (out) => { const m = out.match(/<p class="ownline"[^>]*><span>[^<]*<\/span>([^<]*)<\/p>/); return m && m[1]; };
  const mine = { capital: 12000, expenses: 30000 }; // no fact worked out from one equals the other

  it('works out the new facts: a month at 4 percent, a third off, 1 percent, a month and six months of spending', () => {
    expect(E.ownFacts({ mine: { capital: 12000, expenses: 30000 } })).toMatchObject({ income4: 40, thirdOff: 4000, onePct: 120, monthSpend: 2500, sixMonths: 15000 });
    expect(E.ownFacts({ mine: { capital: 10000, expenses: 25000 } })).toMatchObject({ income4: 33, thirdOff: 3333, onePct: 100, monthSpend: 2083, sixMonths: 12500 }); // rounded to whole euros
    expect(E.ownFacts({ mine: { capital: 12000 } }).sixMonths).toBe(undefined);
    expect(E.ownFacts({ mine: { expenses: 30000 } }).thirdOff).toBe(undefined);
  });

  const LINES = {
    b03c1l1p10: 'Your balance sheet starts with your €12,000, less any debts.',
    b03c2l1p1: 'At €30,000 a year, you need €750,000 to be free. Every euro you cut from your yearly spending lowers that by 25 euros.',
    b03c2l2p4: 'If that rate were 4 percent, your €12,000 would pay about €40 a month.',
    b03c2l2p5: 'Your expense line sits at about €2,500 a month.',
    b03c2l2p10: 'You spend €30,000 a year, so 25 times is €750,000.',
    b03c2l3p11: 'Six months of your spending is about €15,000.',
    b08c1l2p11: 'Your 25-times target is €750,000.',
    b08c2l3p3: 'At €30,000 a year, 25 times is €750,000.',
    b08c2l3p12: 'If your €12,000 fell by a third, you would be down about €4,000.',
    b09c1l3p7: 'On your €12,000, a 1 percent yearly fee is about €120 in the first year.',
  };

  it('each new Card shows its own line once the values are held, and none before', () => {
    for (const [id, text] of Object.entries(LINES)) {
      const card = Object.values(books).flatMap((bk) => items(bk.id)).find((i) => i.id === id);
      expect(card && card.mine, id).toBeTruthy();
      expect(line(cardHtml(card.lesson, id, {})), id).toBe(null);
      expect(line(cardHtml(card.lesson, id, mine)), id).toBe(text);
      const fa = line(cardHtml(card.lesson, id, mine, 'FA'));
      expect(fa, id).toBeTruthy();
      expect(fa, id).not.toMatch(/[{}]|[0-9]/); // every figure filled, in Persian digits
    }
  });

  it('only the listed Cards carry an own line, and books 4, 5 and 11 carry none', () => {
    const got = Object.keys(books).flatMap((b) => items(b).filter((i) => i.mine).map((i) => i.id)).sort();
    expect(got).toEqual(Object.keys(LINES).sort());
  });

  it('asks for capital at the balance sheet, spending at the monthly tabulation, and both where Bernstein asks if you will have enough', () => {
    const after = (book, cardId) => { const l = items(book); return l[l.findIndex((i) => i.id === cardId) + 1]; };
    expect(after('b03', 'b03c1l1p10')).toMatchObject({ kind: 'widget', widget: 'own', asks: ['capital'] });
    expect(after('b03', 'b03c1l3p11')).toMatchObject({ kind: 'widget', widget: 'own', asks: ['expenses'] });
    expect(after('b08', 'b08c2l3p2')).toMatchObject({ kind: 'widget', widget: 'own', asks: ['capital', 'expenses'] });
    const asks = Object.keys(books).flatMap((b) => items(b).filter((i) => i.widget === 'own').map((i) => i.id)).sort();
    expect(asks).toEqual(['b03c1l1w1', 'b03c1l3w1', 'b08c2l3w1']);
  });
});

// Issue #64: books 12, 13, 14, 18, 19 and 20 read through. Graham's Lessons ask the reader to set a rule for a 30 percent
// fall and to pad the 25 times target. The other books have none: Lynch's mirror test names no figure, and the figures
// of books 12, 18, 19 and 20 are Berkshire's, a company's or an experiment's, never the reader's capital or spending.
describe('Books 12, 13, 14, 18, 19 and 20', () => {
  const dir = new URL('../content/books/v3/', import.meta.url);
  const books = {};
  beforeAll(() => {
    for (const id of ['b12', 'b13', 'b14', 'b18', 'b19', 'b20']) {
      books[id] = JSON.parse(fs.readFileSync(new URL(id + '.json', dir), 'utf8'));
      FI.content.registerBook(books[id], id);
    }
  });
  const items = (id) => books[id].circles.flatMap((c) => c.lessons.flatMap((l) => l.items.map((i) => ({ ...i, lesson: l.id }))));
  const cardHtml = (lesson, cardId, mine, mode = 'EN') => {
    let s = R({ ...E.initial(), mode }, { type: 'OPEN_STATION', value: lesson });
    let guard = 40;
    while (s.current !== cardId && guard-- > 0) {
      const k = FI.content.item(lesson, s.current);
      s = R(s, s.phase === 'check' ? { type: 'ANSWER', value: k.answer } : { type: 'CONTINUE' });
    }
    expect(s.current, cardId).toBe(cardId);
    return html({ ...s, mine });
  };
  const line = (out) => { const m = out.match(/<p class="ownline"[^>]*><span>[^<]*<\/span>([^<]*)<\/p>/); return m && m[1]; };
  const mine = { capital: 12000, expenses: 30000 };

  it('works out a fall of 30 percent', () => {
    expect(E.ownFacts({ mine: { capital: 12000 } }).fall30).toBe(3600);
    expect(E.ownFacts({ mine: { capital: 10001 } }).fall30).toBe(3000); // rounded to whole euros
    expect(E.ownFacts({ mine: { expenses: 30000 } }).fall30).toBe(undefined);
  });

  const LINES = {
    b13c1l1p12: 'If all of your €12,000 fell 30 percent, you would be down about €3,600.',
    b13c1l3p11: 'At €30,000 a year, 25 times is €750,000. Any padding goes on top of that.',
  };

  it('each new Card shows its own line once the values are held, and none before', () => {
    for (const [id, text] of Object.entries(LINES)) {
      const card = Object.keys(books).flatMap((b) => items(b)).find((i) => i.id === id);
      expect(card && card.mine, id).toBeTruthy();
      expect(line(cardHtml(card.lesson, id, {})), id).toBe(null);
      expect(line(cardHtml(card.lesson, id, mine)), id).toBe(text);
      const fa = line(cardHtml(card.lesson, id, mine, 'FA'));
      expect(fa, id).toBeTruthy();
      expect(fa, id).not.toMatch(/[{}]|[0-9]/);
    }
  });

  it('only the listed Cards carry an own line, and books 12, 14, 18, 19 and 20 carry none', () => {
    const got = Object.keys(books).flatMap((b) => items(b).filter((i) => i.mine).map((i) => i.id)).sort();
    expect(got).toEqual(Object.keys(LINES).sort());
  });

  it('asks for capital after the 30 percent rule, and spending after the padded target', () => {
    const after = (book, cardId) => { const l = items(book); return l[l.findIndex((i) => i.id === cardId) + 1]; };
    expect(after('b13', 'b13c1l1p12')).toMatchObject({ kind: 'widget', widget: 'own', asks: ['capital'] });
    expect(after('b13', 'b13c1l3p11')).toMatchObject({ kind: 'widget', widget: 'own', asks: ['expenses'] });
    const asks = Object.keys(books).flatMap((b) => items(b).filter((i) => i.widget === 'own').map((i) => i.id)).sort();
    expect(asks).toEqual(['b13c1l1w1', 'b13c1l3w1']);
  });
});

describe('Basics 2 to 6', () => {
  const ids = ['s2', 's3', 's4', 's5', 's6'];
  const cardHtml = (station, cardId, mine, mode = 'EN') => {
    let s = R({ ...E.initial(), mode }, { type: 'OPEN_STATION', value: station });
    let guard = 60;
    while (s.current !== cardId && guard-- > 0) {
      const k = FI.content.item(station, s.current);
      s = R(s, s.phase === 'check' ? { type: 'ANSWER', value: k.answer } : { type: 'CONTINUE' });
    }
    expect(s.current, cardId).toBe(cardId);
    return html({ ...s, mine });
  };
  const line = (out) => { const m = out.match(/<p class="ownline"[^>]*><span>[^<]*<\/span>([^<]*)<\/p>/); return m && m[1]; };

  it('the quarterly net worth log shows the player their capital once it is held, and none before', () => {
    expect(line(cardHtml('s4', 's4c3', {}))).toBe(null);
    expect(line(cardHtml('s4', 's4c3', { capital: 12000 }))).toBe('Your first net worth entry starts from your capital, €12,000, plus anything else you own, less your debts.');
    const fa = line(cardHtml('s4', 's4c3', { capital: 12000 }, 'FA'));
    expect(fa).toBeTruthy();
    expect(fa).not.toMatch(/[{}]|[0-9]/);
  });

  it('only the net worth log carries an own line, and Basics 2, 3, 5 and 6 carry none', () => {
    const got = ids.flatMap((id) => FI.content.station(id).items.filter((i) => i.mine).map((i) => i.id));
    expect(got).toEqual(['s4c3']);
  });

  it('asks for capital right after the net worth log, and Continue skips it', () => {
    const items = FI.content.station('s4').items;
    expect(items[items.findIndex((i) => i.id === 's4c3') + 1]).toMatchObject({ kind: 'widget', id: 's4w2', widget: 'own', asks: ['capital'] });
    const asks = ids.flatMap((id) => FI.content.station(id).items.filter((i) => i.widget === 'own').map((i) => i.id));
    expect(asks).toEqual(['s4w2']);
    let s = R(E.initial(), { type: 'OPEN_STATION', value: 's4' });
    let guard = 40;
    while (s.current !== 's4w2' && guard-- > 0) {
      const k = FI.content.item('s4', s.current);
      s = R(s, s.phase === 'check' ? { type: 'ANSWER', value: k.answer } : { type: 'CONTINUE' });
    }
    expect(html(s)).toContain('data-mine="capital"');
    s = R(s, { type: 'CONTINUE' });
    expect(s.current).toBe('s4k3');
    expect(s.mine).toEqual({});
  });
});

describe('Books 21, 22, 25, 26, 27 and 28', () => {
  const dir = new URL('../content/books/v3/', import.meta.url);
  const books = {};
  beforeAll(() => {
    for (const id of ['b21', 'b22', 'b25', 'b26', 'b27', 'b28']) {
      books[id] = JSON.parse(fs.readFileSync(new URL(id + '.json', dir), 'utf8'));
      FI.content.registerBook(books[id], id);
    }
  });
  const items = (id) => books[id].circles.flatMap((c) => c.lessons.flatMap((l) => l.items.map((i) => ({ ...i, lesson: l.id }))));
  const cardHtml = (lesson, cardId, mine, mode = 'EN') => {
    let s = R({ ...E.initial(), mode }, { type: 'OPEN_STATION', value: lesson });
    let guard = 40;
    while (s.current !== cardId && guard-- > 0) {
      const k = FI.content.item(lesson, s.current);
      s = R(s, s.phase === 'check' ? { type: 'ANSWER', value: k.answer } : { type: 'CONTINUE' });
    }
    expect(s.current, cardId).toBe(cardId);
    return html({ ...s, mine });
  };
  const line = (out) => { const m = out.match(/<p class="ownline"[^>]*><span>[^<]*<\/span>([^<]*)<\/p>/); return m && m[1]; };
  const mine = { capital: 12000, expenses: 30000 };

  it('works out 10 percent of capital', () => {
    expect(E.ownFacts({ mine: { capital: 12000 } }).tenPct).toBe(1200);
    expect(E.ownFacts({ mine: { capital: 10005 } }).tenPct).toBe(1001); // rounded to whole euros
    expect(E.ownFacts({ mine: { expenses: 30000 } }).tenPct).toBe(undefined);
  });

  const LINES = {
    b25c2l1p4: 'In the book&#39;s 90/10 example, only the risky 10 percent can be lost: on your €12,000, about €1,200.',
    b26c1l3p12: 'Now invert for your own money: what would guarantee losing your €12,000?',
  };

  it('each new Card shows its own line once the values are held, and none before', () => {
    for (const [id, text] of Object.entries(LINES)) {
      const card = Object.keys(books).flatMap((b) => items(b)).find((i) => i.id === id);
      expect(card && card.mine, id).toBeTruthy();
      expect(line(cardHtml(card.lesson, id, {})), id).toBe(null);
      expect(line(cardHtml(card.lesson, id, mine)), id).toBe(text);
      const fa = line(cardHtml(card.lesson, id, mine, 'FA'));
      expect(fa, id).toBeTruthy();
      expect(fa, id).not.toMatch(/[{}]|[0-9]/);
    }
  });

  it('only the listed Cards carry an own line, and books 21, 22, 27 and 28 carry none', () => {
    const got = Object.keys(books).flatMap((b) => items(b).filter((i) => i.mine).map((i) => i.id)).sort();
    expect(got).toEqual(Object.keys(LINES).sort());
  });

  it('asks for capital after the barbell split and after the inversion before the net worth log', () => {
    const after = (book, cardId) => { const l = items(book); return l[l.findIndex((i) => i.id === cardId) + 1]; };
    expect(after('b25', 'b25c2l1p4')).toMatchObject({ kind: 'widget', id: 'b25c2l1w1', widget: 'own', asks: ['capital'] });
    expect(after('b26', 'b26c1l3p12')).toMatchObject({ kind: 'widget', id: 'b26c1l3w1', widget: 'own', asks: ['capital'] });
    const asks = Object.keys(books).flatMap((b) => items(b).filter((i) => i.widget === 'own').map((i) => i.id)).sort();
    expect(asks).toEqual(['b25c2l1w1', 'b26c1l3w1']);
  });
});
