import { describe, it, expect, beforeAll } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadModules } from './load.mjs';
import { reducer, fakeStorage } from './helpers.mjs';

// Issue #41: the Money Machine. Coins buy Parts, Parts pay Coins a day, one Gauge, away income for at most 3 days.
const here = path.dirname(fileURLToPath(import.meta.url));
let FI, R, E, root;
const html = (s) => { FI.render.render(root, s, FI.content); return root.innerHTML; };
const day = (n) => ({ type: 'TICK', value: n, roll: 0, at: n * 86400000 });
const cont = { type: 'CONTINUE' };
const buy = (kind) => ({ type: 'BUY_PART', value: kind });
const start = (n = 100) => R(E.initial(), day(n));
const rich = (s, coins) => ({ ...s, coins, earned: coins });

beforeAll(() => {
  globalThis.document = { documentElement: { lang: '', dir: '' } };
  globalThis.CSS = { escape: (x) => x };
  FI = loadModules(['content', 'engine', 'store', 'render']);
  E = FI.engine; R = reducer(E, FI.content);
  root = { innerHTML: '', querySelector: () => null, querySelectorAll: () => [] };
});

describe('Parts and prices', () => {
  it('start at the values of the spec', () => {
    expect(E.PARTS).toEqual({ fund: { price: 60, pay: 2 }, flat: { price: 200, pay: 8 }, firm: { price: 500, pay: 20 } });
    expect(E.DAILY_COST).toBe(40);
    expect(E.MACHINE_AWAY_MAX).toBe(3);
  });
  it('rise 15% for each one already owned, rounded up', () => {
    expect(E.partPrice('fund', 0)).toBe(60);
    expect(E.partPrice('fund', 1)).toBe(69);
    expect(E.partPrice('fund', 2)).toBe(80); // 69 * 1.15 = 79.35
    expect(E.partPrice('flat', 1)).toBe(230);
    expect(E.partPrice('firm', 1)).toBe(575);
  });
});

describe('BUY_PART', () => {
  it('takes the price and adds one Part; Coins earned stay', () => {
    const s = R(rich(start(), 100), buy('fund'));
    expect(s.coins).toBe(40);
    expect(s.earned).toBe(100);
    expect(s.machine.parts).toEqual({ fund: 1, flat: 0, firm: 0 });
    expect(s.events).toContain('bought');
    const t = R(rich(s, 69), buy('fund'));
    expect(t.coins).toBe(0);
    expect(t.machine.parts.fund).toBe(2);
  });
  it('refuses without enough Coins', () => {
    const s0 = rich(start(), 59);
    const s = R(s0, buy('fund'));
    expect(s.coins).toBe(59);
    expect(s.machine.parts.fund).toBe(0);
    expect(s.events).not.toContain('bought');
    const t = R(rich(start(), 499), buy('firm'));
    expect(t.machine.parts.firm).toBe(0);
  });
  it('refuses at the risen price when only the start price is held', () => {
    const s = R(rich(start(), 128), buy('fund'), buy('fund')); // 60, then 69 is more than the 68 left
    expect(s.machine.parts.fund).toBe(1);
    expect(s.coins).toBe(68);
  });
  it('refuses a Part that does not exist', () => {
    for (const v of ['house', '', null, undefined, 'constructor', '__proto__']) {
      const s = R(rich(start(), 1000), { type: 'BUY_PART', value: v });
      expect(s.coins).toBe(1000);
      expect(s.machine.parts).toEqual({ fund: 0, flat: 0, firm: 0 });
    }
  });
});

describe('Away income', () => {
  const owner = () => R(rich(start(100), 60 + 200), buy('fund'), buy('flat')); // income 10 a day
  it('pays nothing on the day a Part is bought', () => {
    const s = R(owner(), day(100));
    expect(s.coins).toBe(0);
    expect(s.machineNote).toBe(null);
  });
  it('pays 1, 3 and 3 days of income for 1, 3 and 9 days away', () => {
    expect(E.machineIncome(owner())).toBe(10);
    for (const [away, days] of [[1, 1], [3, 3], [9, 3]]) {
      const s = R(owner(), day(100 + away));
      expect(s.coins).toBe(days * 10);
      expect(s.earned).toBe(260 + days * 10);
      expect(s.machineNote).toEqual({ n: days * 10, days });
      expect(s.events).toContain('machine');
    }
  });
  it('a Part bought today pays from tomorrow; the Parts already owned pay for today as usual', () => {
    let s = R(owner(), day(101)); // +10
    s = R(rich(s, s.coins + 500), buy('firm')); // bought on day 101
    const coins = s.coins;
    s = R(s, day(102));
    expect(s.coins - coins).toBe(10 + 20);
  });
  it('a day is paid once, and a clock moved back pays nothing', () => {
    let s = R(owner(), day(102));
    expect(s.coins).toBe(20);
    s = R(s, day(102), day(101), day(102));
    expect(s.coins).toBe(20);
    s = R(s, day(103));
    expect(s.coins).toBe(30);
  });
  it('the return screen comes once a day and never when the machine earned nothing', () => {
    let s = R(owner(), day(101));
    expect(s.machineNote).toEqual({ n: 10, days: 1 });
    s = R(s, { type: 'DISMISS_MACHINE_NOTE' });
    expect(s.machineNote).toBe(null);
    s = R(s, day(101), { type: 'OPEN_MACHINE' }, { type: 'BACK_TO_PATH' });
    expect(s.machineNote).toBe(null);
    const empty = R(start(100), day(103));
    expect(empty.machineNote).toBe(null);
    expect(empty.events).not.toContain('machine');
  });
  it('counts toward Coins held, not toward any Quest, Record or XP', () => {
    const s0 = owner(); const s = R(s0, day(103));
    expect(s.xp).toBe(s0.xp);
    expect(s.records).toEqual(s0.records);
    expect(s.quests.list.every((x) => x.have === 0)).toBe(true);
    expect(s.days[103] ? s.days[103].xp : 0).toBe(0);
    expect(s.events).not.toContain('coin');
  });
  it('a first day with no Parts only starts the count', () => {
    const s = R(E.initial(), day(50));
    expect(s.machine.day).toBe(50);
    expect(s.coins).toBe(0);
  });
});

describe('Machine screen and saves', () => {
  it('OPEN_MACHINE opens the Machine screen and BACK_TO_PATH leaves it', () => {
    const s = R(start(), { type: 'OPEN_MACHINE' });
    expect(s.screen).toBe('machine');
    expect(R(s, { type: 'BACK_TO_PATH' }).screen).toBe('path');
  });
  it('the machine is durable and the note is not', () => {
    expect(E.DURABLE).toContain('machine');
    expect(E.DURABLE).not.toContain('machineNote');
    const st = fakeStorage();
    const s = R(rich(start(100), 60), buy('fund'), day(101));
    FI.store.save(st, s);
    const back = R(E.initial(), { type: 'HYDRATE', value: FI.store.load(st) });
    expect(back.machine).toEqual({ parts: { fund: 1, flat: 0, firm: 0 }, day: 101 });
    expect(back.machineNote).toBe(null);
  });
  it('a save from before the machine loads without loss and starts an empty machine', () => {
    const old = { mode: 'FA', coins: 340, earned: 500, xp: 150, lit: { s1: true }, farePassed: { s1: true }, streak: { n: 4, best: 6, last: 99 }, freezes: 1 };
    let s = R(E.initial(), { type: 'HYDRATE', value: old });
    expect(s.coins).toBe(340); expect(s.earned).toBe(500); expect(s.xp).toBe(150); expect(s.mode).toBe('FA'); expect(s.freezes).toBe(1);
    expect(s.machine).toEqual({ parts: { fund: 0, flat: 0, firm: 0 }, day: null });
    s = R(s, day(100));
    expect(s.coins).toBe(340);
    expect(s.machine.day).toBe(100);
  });
  it('a damaged machine in a save is dropped, the rest kept', () => {
    for (const bad of [{ parts: { fund: -1, flat: 0, firm: 0 }, day: 1 }, { parts: { fund: 1, flat: 0 }, day: 1 }, { parts: { fund: 1.5, flat: 0, firm: 0 }, day: 1 }, { parts: { fund: 1, flat: 0, firm: 0 }, day: 'x' }, { parts: { fund: 1, flat: 0, firm: 0 }, day: 1, x: 1 }, 'machine']) {
      expect(E.badKeys({ machine: bad })).toEqual(['machine']);
      const s = R(E.initial(), { type: 'HYDRATE', value: { coins: 9, machine: bad } });
      expect(s.coins).toBe(9);
      expect(s.machine.parts.fund).toBe(0);
    }
    expect(E.badKeys({ machine: { parts: { fund: 3, flat: 1, firm: 0 }, day: 20000 } })).toEqual([]);
  });
  it('a restored backup from days ago pays at most three days, once', () => {
    const data = { coins: 0, earned: 0, machine: { parts: { fund: 0, flat: 1, firm: 0 }, day: 90 } };
    let s = R(start(100), { type: 'RESTORE', value: data, roll: 0 });
    expect(s.coins).toBe(24);
    s = R(s, day(100));
    expect(s.coins).toBe(24);
  });
  it('RESET empties the machine', () => {
    const s = R(rich(start(), 60), buy('fund'), { type: 'RESET', roll: 0 });
    expect(s.machine.parts.fund).toBe(0);
  });
});

// The tuning rule of the spec: with 2 clean Lessons a day and every Coin spent on Parts,
// machine income per day stays below Lesson income per day for the first 21 days.
describe('Tuning rule', () => {
  beforeAll(() => {
    const dir = path.join(here, '..', 'content', 'books', 'v3');
    for (const f of fs.readdirSync(dir).filter((x) => /^b\d\d\.json$/.test(x))) { const b = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); FI.content.registerBook(b, b.id); }
  });
  // `pick` names the reward taken at the end; Coins are taken when it cannot be.
  function pass(s, id, pick = 'coins') {
    s = R(s, { type: 'OPEN_STATION', value: id });
    let guard = 800;
    while (s.phase !== 'fare-passed' && guard-- > 0) s = s.phase === 'check' || s.phase === 'fare' ? R(s, { type: 'ANSWER', value: FI.content.item(id, s.current).answer }) : R(s, cont);
    expect(s.phase).toBe('fare-passed');
    while (s.end && s.end.step !== 'onward') s = s.end.step === 'pick' ? R(s, { type: 'TAKE_PICK', value: pick }, { type: 'TAKE_PICK', value: 'coins' }, cont) : R(s, cont);
    return R(s, { type: 'BACK_TO_PATH' });
  }
  // Strategies for spending every Coin: the best pay per Coin first, the cheapest first, and the biggest first.
  const STRATEGIES = {
    best: (s) => E.PART_KINDS.map((k) => ({ k, p: E.partCost(s, k) })).sort((a, b) => E.PARTS[b.k].pay / b.p - E.PARTS[a.k].pay / a.p),
    cheap: (s) => E.PART_KINDS.map((k) => ({ k, p: E.partCost(s, k) })).sort((a, b) => a.p - b.p),
    big: (s) => E.PART_KINDS.map((k) => ({ k, p: E.partCost(s, k) })).reverse(),
  };
  function spend(s, order) {
    for (let guard = 0; guard < 200; guard++) {
      const pick = order(s).find((x) => x.p <= s.coins);
      if (!pick) return s;
      s = R(s, buy(pick.k));
    }
    return s;
  }
  // 21 days of 2 clean Lessons, every other Coin taken and spent too. One row a day: what the machine and the Lessons paid,
  // and the Coins that Part discounts saved.
  function play(order, pick) {
    const lessons = FI.content.sections.flatMap((sec) => sec.runs).filter((id) => { const st = FI.content.station(id); return st && st.items && st.items.some((i) => i.kind === 'check'); });
    expect(lessons.length).toBeGreaterThanOrEqual(42);
    let s = R(E.initial(), day(1000)); let next = 0; const rows = [];
    for (let d = 0; d < 21; d++) {
      if (d > 0) s = R(s, day(1000 + d));
      const machine = E.machineIncome(s);
      const c0 = s.earned;
      s = pass(s, lessons[next++], pick); s = pass(s, lessons[next++], pick);
      const lesson = s.earned - c0; // what the two Lessons paid: Combo, clean bonus and the Coins picked
      // Every other Coin is taken and spent too, so the machine grows as fast as real play allows.
      if (E.questsToday(s) && E.questsToday(s).chest === 'ready') s = R(s, { type: 'OPEN_QUEST_CHEST', value: 0.5 });
      for (const sec of FI.content.sections) for (const c of sec.circles || []) if (s.lit[c.id] && !s.pathChests[c.id]) s = R(s, { type: 'OPEN_PATH_CHEST', circle: c.id });
      const before = s; s = spend(s, order);
      // only the first Part bought in a day can have a discount
      const first = order(before).find((x) => x.p <= before.coins);
      rows.push({ d, machine, lesson, saved: first ? E.partPrice(first.k, before.machine.parts[first.k]) - first.p : 0 });
    }
    return rows;
  }
  for (const [name, order] of Object.entries(STRATEGIES)) {
    it(`holds for 21 days, spending on ${name}`, () => {
      const rows = play(order, 'coins');
      for (const r of rows) expect(r.machine, `day ${r.d}: machine ${r.machine}, Lessons ${r.lesson}`).toBeLessThan(r.lesson);
      expect(rows[20].machine).toBeGreaterThan(0);
    });

    // A Part discount is Lesson pay too: the Coins it saves count. It lands on the day of a purchase, so the rule is held week by week.
    // Counted in Coins paid alone, the machine does pass the Lessons from about day 17 (ADR-0013).
    it(`holds in each week when every Pick is a Part discount, spending on ${name}`, () => {
      const rows = play(order, 'discount');
      for (const w of [0, 1, 2]) {
        const week = rows.slice(w * 7, w * 7 + 7); const sum = (k) => week.reduce((a, r) => a + r[k], 0);
        expect(sum('machine'), `week ${w + 1}`).toBeLessThan(sum('lesson') + sum('saved'));
      }
      expect(rows.reduce((a, r) => a + r.saved, 0)).toBeGreaterThan(0);
    });
  }
});

describe('Gauge, panel, screen and return screen render', () => {
  const owner = (coins = 0) => R(rich(start(100), 60 + 200 + coins), buy('fund'), buy('flat'));
  it('the Path holds the panel twice: above the first Section on a phone, in the rail on a desktop', () => {
    const out = html(owner());
    expect(out).toContain('machinepanel inmain');
    expect(out).toContain('machinepanel inrail');
    expect(out.indexOf('machinepanel inmain')).toBeLessThan(out.indexOf('class="sections"'));
    expect(out).toContain('10 of 40 Coins a day');
    expect(out).toContain('Daily cost: 40 Coins');
    expect(out).toContain('&quot;OPEN_MACHINE&quot;');
  });
  for (const [mode, words] of [['EN', ['Money Machine', 'Index fund', 'Rented flat', 'Small business', 'Pays 2 a day', 'Owned: 1', 'Buy · 69 Coins']], ['FA', ['ماشین پول', 'صندوق شاخصی', 'آپارتمان اجاره‌ای', 'کسب‌وکار کوچک', '۶۹']], ['BOTH', ['Money Machine', 'Index fund']]]) {
    it(`the Machine screen and the Gauge render in ${mode}`, () => {
      const s = R(owner(), { type: 'SET_MODE', value: mode }, { type: 'OPEN_MACHINE' });
      const out = html(s);
      for (const w of words) expect(out).toContain(w);
      expect(out).toContain('class="gauge"');
      expect(out).toContain('role="meter"');
      expect(out.match(/data-part="/g).length).toBe(3);
      expect(html(R(s, { type: 'BACK_TO_PATH' }))).toContain('machinepanel inmain');
    });
  }
  it('a Part that cannot be paid for is disabled', () => {
    const out = html(R(owner(), { type: 'OPEN_MACHINE' }));
    expect(out).toMatch(/BUY_PART&quot;,&quot;value&quot;:&quot;firm&quot;}" disabled/);
  });
  it('names independence once income reaches the Daily cost', () => {
    let s = R(rich(start(100), 2000), buy('firm'), buy('firm'));
    expect(E.machineIncome(s)).toBe(40); // exactly the Daily cost
    const out = html(s);
    expect(out).toContain('gauge free');
    expect(out).toContain('That is independence.');
    expect(html(R(s, { type: 'SET_MODE', value: 'FA' }))).toContain('این یعنی استقلال');
  });
  it('the return screen names the Coins and the days, in every mode, and Collect closes it', () => {
    let s = R(owner(), day(103));
    expect(html(s)).toContain('Your machine earned <span class="cn">30</span> Coins');
    expect(html(s)).toContain('For the 3 days since you were last here.');
    expect(html(R(owner(), day(101)))).toContain('For the 1 day since you were last here.');
    expect(html(R(s, { type: 'SET_MODE', value: 'FA' }))).toContain('<span class="cn">۳۰</span>');
    expect(html(R(s, { type: 'SET_MODE', value: 'BOTH' }))).toContain('machinereturn');
    s = R(s, { type: 'DISMISS_MACHINE_NOTE' });
    expect(s.events).toContain('collected');
    expect(html(s)).not.toContain('machinereturn');
  });
});
