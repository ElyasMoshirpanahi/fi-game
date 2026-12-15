import { describe, it, expect, beforeAll } from 'vitest';
import { loadModules } from './load.mjs';
import { reducer, fakeStorage } from './helpers.mjs';

// Issue #42: a finished Lesson offers a Pick of up to three rewards, and a Circle Chest pays a fixed amount.
// Expected numbers are the ones in the spec, written out: 15 or 25 Coins, 20% or 35% off, 30 Coins for a Circle.
let FI, R, E, root;
const q = (action) => JSON.stringify(action).replace(/"/g, '&quot;');
const html = (s) => { FI.render.render(root, s, FI.content); return root.innerHTML; };
const cont = { type: 'CONTINUE' };
const take = (value) => ({ type: 'TAKE_PICK', value });
const wrongFor = (k) => (k.type === 'tf' ? !k.answer : k.type === 'order' ? [...k.answer].reverse() : (k.answer + 1) % k.options.length);

beforeAll(() => {
  globalThis.document = { documentElement: { lang: '', dir: '' } };
  globalThis.CSS = { escape: (x) => x };
  FI = loadModules(['content', 'engine', 'store', 'render']);
  E = FI.engine; R = reducer(E, FI.content);
  root = { innerHTML: '', querySelector: () => null, querySelectorAll: () => [] };
});

// Play a Station to its passed Fare, with one Check answered wrong when `miss` is set, then tap past the scoreboard.
function toPick(s, id, miss = false) {
  s = R(s, { type: 'OPEN_STATION', value: id });
  let left = miss ? 1 : 0; let guard = 800;
  while (s.phase !== 'fare-passed' && guard-- > 0) {
    if (s.phase === 'check' || s.phase === 'fare') {
      const k = FI.content.item(id, s.current);
      if (left && s.phase === 'check') { left = 0; s = R(s, { type: 'ANSWER', value: wrongFor(k) }); }
      s = R(s, { type: 'ANSWER', value: k.answer });
    } else s = R(s, cont);
  }
  return R(s, cont);
}
const clean = () => toPick(E.initial(), 's1');
const missed = () => toPick(E.initial(), 's1', true);
// Three Lessons passed, so Hearts are on; n Hearts held.
const heartsOn = (n) => ({ ...E.initial(), farePassed: { s2: true, s3: true, s4: true }, hearts: { n, at: null, day: null } });
const kinds = (s) => E.pickOffers(s).map((o) => o.kind);
// The saved values a Pick may change.
const held = (s) => ({ coins: s.coins, earned: s.earned, shards: s.shards, discount: s.discount, hearts: s.hearts.n, xp: s.xp });

describe('What a Pick offers', () => {
  it('after a clean Lesson: 25 Coins, 35% off the next Part, one Shard', () => {
    const s = clean();
    expect(s.end.step).toBe('pick');
    expect(E.pickOffers(s)).toEqual([{ kind: 'coins', n: 25 }, { kind: 'discount', n: 35, ok: true }, { kind: 'shard', n: 1 }]);
  });

  it('after a Lesson with a miss: 15 Coins and 20% off, and no Shard', () => {
    expect(E.pickOffers(missed())).toEqual([{ kind: 'coins', n: 15 }, { kind: 'discount', n: 20, ok: true }]);
  });

  it('after a miss with Hearts on, offers a Heart only when one is missing', () => {
    expect(kinds(toPick(heartsOn(3), 's1', true))).toEqual(['coins', 'discount', 'heart']);
    const full = toPick(heartsOn(5), 's1', true);
    expect(kinds({ ...full, hearts: { ...full.hearts, n: 5 } })).toEqual(['coins', 'discount']);
  });

  it('a clean Lesson offers the Shard, never a Heart', () => {
    expect(kinds(toPick(heartsOn(3), 's1'))).toEqual(['coins', 'discount', 'shard']);
  });
});

describe('Each Pick changes exactly its own value', () => {
  it('Coins', () => {
    const a = clean(); const b = R(a, take('coins'));
    expect(held(b)).toEqual({ ...held(a), coins: a.coins + 25, earned: a.earned + 25 });
    const c = missed(); const d = R(c, take('coins'));
    expect(held(d)).toEqual({ ...held(c), coins: c.coins + 15, earned: c.earned + 15 });
    expect(b.events).toEqual(expect.arrayContaining(['chest', 'coin']));
  });

  it('Part discount', () => {
    const a = clean(); expect(held(R(a, take('discount')))).toEqual({ ...held(a), discount: 35 });
    const c = missed(); expect(held(R(c, take('discount')))).toEqual({ ...held(c), discount: 20 });
  });

  it('Shard', () => {
    const a = clean(); const b = R(a, take('shard'));
    expect(held(b)).toEqual({ ...held(a), shards: a.shards + 1 });
    expect(b.events).toEqual(expect.arrayContaining(['chest', 'shard']));
  });

  it('Heart', () => {
    const a = toPick(heartsOn(3), 's1', true); // the miss costs one: 2 left
    expect(a.hearts.n).toBe(2);
    expect(held(R(a, take('heart')))).toEqual({ ...held(a), hearts: 3 });
  });

  it('is taken once', () => {
    const s = R(clean(), take('coins'));
    expect(held(R(s, take('coins')))).toEqual(held(s));
    expect(held(R(s, take('shard')))).toEqual(held(s));
  });

  it('refuses a reward that is not offered, and leaves the Pick open', () => {
    const a = missed();
    for (const v of ['shard', 'heart', 'gold', undefined]) expect(held(R(a, take(v)))).toEqual(held(a));
    expect(held(R(R(a, take('shard')), take('coins'))).coins).toBe(a.coins + 15);
  });

  it('a number sent with the action changes nothing', () => {
    const a = clean();
    expect(R(a, { ...take('coins'), roll: 0.99 }).coins).toBe(a.coins + 25);
    expect(held(R(a, { type: 'OPEN_CHEST', value: 0.99 }))).toEqual(held(a));
  });
});

describe('A Part discount', () => {
  const rich = (discount) => ({ ...E.initial(), coins: 1000, earned: 1000, discount });
  const buy = (value) => ({ type: 'BUY_PART', value });

  it('lowers the price of the next Part once, then the full price is back', () => {
    const a = R(rich(35), buy('fund')); // 60 less 35% is 39
    expect(a.coins).toBe(961);
    expect(a.discount).toBe(0);
    expect(a.machine.parts.fund).toBe(1);
    expect(R(a, buy('fund')).coins).toBe(961 - 69); // the second costs 69, with no discount left
  });

  it('rounds the price up', () => {
    const owned = (d) => ({ ...rich(d), machine: { parts: { fund: 1, flat: 0, firm: 0 }, day: null } });
    expect(1000 - R(owned(20), buy('fund')).coins).toBe(56); // 69 less 20% is 55.2
    expect(1000 - R(owned(35), buy('fund')).coins).toBe(45); // 69 less 35% is 44.85
  });

  it('makes a Part affordable that full price would not, and stays held when the purchase fails', () => {
    expect(R({ ...rich(35), coins: 39 }, buy('fund'))).toMatchObject({ coins: 0, discount: 0 });
    const s = R({ ...rich(35), coins: 38 }, buy('fund'));
    expect(s).toMatchObject({ coins: 38, discount: 35 });
    expect(s.machine.parts.fund).toBe(0);
  });

  it('is not spent by a Freeze or a Heart refill, and does not lower their price', () => {
    const s = R({ ...rich(35), hearts: { n: 4, at: null, day: null } }, { type: 'REFILL_HEARTS' }, { type: 'BUY_FREEZE' });
    expect(s).toMatchObject({ coins: 1000 - 30 - 250, discount: 35 });
  });

  it('is held one at a time: a better one replaces it, an equal or lower one cannot be taken', () => {
    const better = { ...clean(), discount: 20 };
    expect(R(better, take('discount')).discount).toBe(35);
    const worse = { ...missed(), discount: 35 };
    expect(E.pickOffers(worse)[1]).toEqual({ kind: 'discount', n: 20, ok: false });
    const s = R(worse, take('discount'));
    expect(s.discount).toBe(35);
    expect(s.end.pick.taken).toBeNull(); // the Pick is still open
    expect(R(s, take('coins')).coins).toBe(worse.coins + 15);
  });
});

describe('A Pick that was not taken', () => {
  it('pays its Coins when the player leaves', () => {
    const a = clean(); const b = R(a, { type: 'BACK_TO_PATH' });
    expect(held(b)).toEqual({ ...held(a), coins: a.coins + 25, earned: a.earned + 25 });
    expect(b.owed).toBeNull();
  });

  it('is offered again after a reload, then the Lesson ends as usual', () => {
    const a = clean(); const storage = fakeStorage(); FI.store.save(storage, a);
    let s = R(E.initial(), { type: 'HYDRATE', value: FI.store.load(storage) }, { type: 'TICK', value: 0, roll: 0 });
    expect(s).toMatchObject({ screen: 'station', stationId: 's1', phase: 'fare-passed' });
    expect(s.end.step).toBe('pick');
    expect(held(s)).toEqual(held(a));
    s = R(s, take('discount'));
    expect(s.discount).toBe(35);
    s = R(s, cont); expect(s.end.step).toBe('onward');
    s = R(s, cont); expect(s.screen).toBe('path');
  });

  it('a save from before the Pick, with an unopened Chest, loads into the Pick and loses nothing', () => {
    const base = FI.store.durable(clean());
    const { discount, ...old } = base; // that save has no discount
    for (const [gold, lo, hi, coins] of [[true, 15, 40, 25], [false, 5, 18, 15]]) {
      const value = { ...old, owed: { lo, hi, gold } };
      expect(E.badKeys(value)).toEqual([]);
      const s = R(E.initial(), { type: 'HYDRATE', value });
      expect(s.end.step).toBe('pick');
      expect(held(s)).toEqual({ coins: old.coins, earned: old.earned, shards: 0, discount: 0, hearts: 5, xp: old.xp });
      expect(R(s, take('coins')).coins).toBe(old.coins + coins);
    }
  });

  it('pays its Coins quietly when the Lesson cannot be shown (the book is not loaded, or no place is saved)', () => {
    const base = FI.store.durable(clean());
    for (const run of [null, { stationId: 'b01c1l1', pos: 12 }]) {
      const s = R(E.initial(), { type: 'HYDRATE', value: { ...base, run } });
      expect(s.screen).toBe('path');
      expect(s.coins).toBe(base.coins + 25);
      expect(s.owed).toBeNull();
      expect(s.events).toEqual([]);
    }
  });
});

describe('Saved discount', () => {
  it('survives a reload, and a wrong value is refused', () => {
    const s = R(clean(), take('discount'));
    expect(R(E.initial(), { type: 'HYDRATE', value: FI.store.durable(s) }).discount).toBe(35);
    for (const bad of [100, -5, 34, '35', null]) expect(E.badKeys({ discount: bad })).toEqual(['discount']);
    for (const good of [0, 20, 35]) expect(E.badKeys({ discount: good })).toEqual([]);
    expect(R(E.initial(), { type: 'HYDRATE', value: { coins: 5 } }).discount).toBe(0);
  });
});

describe('What the player sees', () => {
  const inMode = (s, mode) => html({ ...s, mode });

  it('a Lesson with a miss and no Heart missing shows two cards', () => {
    const out = html(missed());
    expect(out.match(/&quot;TAKE_PICK&quot;/g)).toHaveLength(2);
    expect(out).toContain('15 Coins');
    expect(out).toContain('20% off your next Part');
  });

  it('a discount no better than the one held is shown, off, with the one held named', () => {
    const out = html({ ...missed(), discount: 35 });
    expect(out).not.toContain(q(take('discount')));
    expect(out).toContain('You already hold 35% off');
  });

  it('names what was taken', () => {
    expect(html(R(clean(), take('discount')))).toContain('35% off your next Part');
    expect(html(R(clean(), take('shard')))).toContain('One shard. Five make a Path colour.');
    expect(html(R(toPick(heartsOn(3), 's1', true), take('heart')))).toContain('You have 3 of 5 hearts.');
  });

  it('the Machine screen shows the discount held and the lower prices, and neither once it is used', () => {
    const s = R({ ...E.initial(), coins: 500, earned: 500, discount: 35 }, { type: 'OPEN_MACHINE' });
    const out = html(s);
    expect(out).toContain('Your next Part is 35% off.');
    expect(out).toContain('Buy · <s>60</s> 39 Coins'); // the old price sits next to the new one, after the verb
    const after = html(R(s, { type: 'BUY_PART', value: 'fund' }));
    expect(after).not.toContain('% off');
    expect(after).not.toContain('<s>');
    expect(after).toContain('Buy · 69 Coins');
  });

  it('the Circle Chest names its 30 Coins before it is opened', () => {
    const c = FI.content.sections.find((sec) => sec.circles).circles[0];
    const out = html({ ...E.initial(), lit: { [c.id]: true } });
    expect(out).toContain('Open the chest · 30 ');
    expect(out).not.toContain('30–');
  });

  it('every string exists in English and Persian', () => {
    const screens = [clean(), missed(), { ...missed(), discount: 35 }, toPick(heartsOn(3), 's1', true),
      ...['coins', 'discount', 'shard'].map((v) => R(clean(), take(v))), R(toPick(heartsOn(3), 's1', true), take('heart')),
      R({ ...E.initial(), discount: 20 }, { type: 'OPEN_MACHINE' })];
    for (const s of screens) {
      for (const mode of ['EN', 'FA', 'BOTH']) expect(inMode(s, mode)).not.toMatch(/undefined|\{\w+\}/);
      const panel = inMode(s, 'FA').match(/<main[\s\S]*<\/main>/)[0].replace(/<[^>]*>/g, ' ');
      expect(panel).not.toMatch(/[A-Za-z]{3,}/);
    }
  });
});
