import { describe, it, expect, beforeAll } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadModules } from './load.mjs';
import { reducer, fakeStorage } from './helpers.mjs';
import { checkShape, buildsOk, bareModelCards, MODEL_KEYS } from '../scripts/validate-book-v3.mjs';

// Issue #44: three kinds of Check that run a Model. A Draw (s1k8), a Tweak (s1k9) and a Build (s1k10), at the end of Station s1.
const here = path.dirname(fileURLToPath(import.meta.url));
let FI, E, C, R, root;
const DAY = 100;
const html = (s) => { FI.render.render(root, s, FI.content); return root.innerHTML; };
const q = (action) => JSON.stringify(action).replace(/"/g, '&quot;');

beforeAll(() => {
  globalThis.document = { documentElement: { lang: '', dir: '' } };
  globalThis.CSS = { escape: (x) => x };
  FI = loadModules(['content', 'engine', 'store', 'render']);
  E = FI.engine; C = FI.content; R = reducer(E, C);
  root = { innerHTML: '', querySelector: () => null, querySelectorAll: () => [] };
});

const start = (hearts = false) => {
  let s = R(E.initial(), { type: 'TICK', value: DAY, roll: 0 });
  if (hearts) s = R(s, { type: 'HYDRATE', value: { farePassed: { s3: true, s4: true, s5: true }, hearts: { n: 5, at: null, day: DAY } } });
  return s;
};
const answerOf = (k) => k.answer;
function upTo(s, stationId, checkId, combo = 0) {
  s = R(s, { type: 'OPEN_STATION', value: stationId, at: 1000 });
  let guard = 200;
  while (s.current !== checkId && guard-- > 0) {
    if (s.phase === 'check') s = R(s, { type: 'ANSWER', value: answerOf(C.item(stationId, s.current)), at: 1000 });
    else s = R(s, { type: 'CONTINUE' });
  }
  expect(s.current).toBe(checkId);
  expect(s.phase).toBe('check');
  return combo ? { ...s, combo } : s;
}
function finishLesson(s) {
  let guard = 400;
  while (s.phase !== 'fare-passed' && guard-- > 0) {
    if (s.phase === 'check' || s.phase === 'fare') {
      const k = C.item(s.stationId, s.current);
      s = k.type === 'sort' ? R(s, ...k.items.map((i) => ({ type: 'SORT_DROP', value: { item: i.id, bucket: i.bucket } }))) : R(s, { type: 'ANSWER', value: k.answer, at: 2000 });
    } else s = R(s, { type: 'CONTINUE' });
  }
  return s;
}
// Every Fare question s1 can ask: fail the Fare again and again, so its rotation walks the whole pool.
function farePool() {
  let s = R(start(), { type: 'OPEN_STATION', value: 's1', at: 1000 });
  const asked = new Set();
  for (let round = 0; round < 8; round++) {
    let guard = 200;
    while (s.phase !== 'fare' && guard-- > 0) s = s.phase === 'check' ? R(s, { type: 'ANSWER', value: C.item('s1', s.current).answer }) : R(s, { type: 'CONTINUE' });
    s.fare.questions.forEach((id) => asked.add(id));
    const k = C.item('s1', s.current);
    s = R(s, { type: 'ANSWER', value: k.type === 'tf' ? !k.answer : (k.answer + 1) % k.options.length });
    while (s.phase === 'fare') s = R(s, { type: 'ANSWER', value: C.item('s1', s.current).answer });
    s = R(s, { type: 'CONTINUE' });
  }
  return asked;
}
const recapTypes = () => {
  let r = R(start(), { type: 'HYDRATE', value: { farePassed: { s1: true, s2: true, s3: true, s4: true, s5: true, s6: true }, lit: { s1: true } } });
  const types = [];
  for (const sec of C.sections.filter((x) => x.runs.includes('s1'))) {
    r = R(r, { type: 'OPEN_RECAP', value: sec.id });
    if (r.review) types.push(...Object.values(r.review.pool).map((e) => e.check.type));
  }
  return types;
};

describe('Models', () => {
  it('compound: 100 a month at 7 percent for 30 years ends near 121,997, and 36,000 of it is paid in', () => {
    const out = E.runModel('compound', { monthly: 100, years: 30, rate: 7 });
    expect(out.end).toBeCloseTo(121997.1, 0);
    expect(out.paid).toBe(36000);
    expect(out.growth).toBeCloseTo(85997.1, 0);
  });

  it('compound: known values at 5 percent, and no growth at 0 percent or 0 years', () => {
    expect(Math.round(E.runModel('compound', { monthly: 100, years: 30, rate: 5 }).end)).toBe(83226);
    expect(Math.round(E.runModel('compound', { monthly: 200, years: 20, rate: 5 }).end)).toBe(82207);
    expect(Math.round(E.runModel('compound', { monthly: 100, years: 40, rate: 5 }).end)).toBe(152602);
    expect(E.runModel('compound', { monthly: 100, years: 10, rate: 0 })).toEqual({ end: 12000, paid: 12000, growth: 0 });
    expect(E.runModel('compound', { monthly: 100, years: 0, rate: 5 }).end).toBe(0);
  });

  it('paycheck: splits an income into spend, cash at 0 percent and invested money, after N years', () => {
    const out = E.runModel('paycheck', { income: 2000, cash: 300, invest: 100, years: 10, rate: 5 });
    expect(out.spend).toBe(1600);
    expect(out.cash).toBe(36000);
    expect(Math.round(out.invested)).toBe(15528);
    expect(out.paid).toBe(12000);
    expect(Math.round(out.growth)).toBe(3528);
    expect(Math.round(out.total)).toBe(51528);
  });

  it('an unknown Model runs nothing, and the validator knows the same Models as the engine', () => {
    expect(E.runModel('lottery', {})).toBeNull();
    expect(Object.keys(MODEL_KEYS).sort()).toEqual(Object.keys(E.MODELS).sort());
    for (const [id, keys] of Object.entries(MODEL_KEYS)) expect(Object.keys(E.runModel(id, {})).sort(), id).toEqual([...keys.out].sort());
  });
});

describe('The samples in the first Section', () => {
  const s1 = () => C.station('s1').items;

  it('s1 holds one Draw, one Tweak and one Build, each with a good shape and its own Card before it', () => {
    for (const [id, type] of [['s1k8', 'draw'], ['s1k9', 'tweak'], ['s1k10', 'build']]) {
      const k = C.item('s1', id);
      expect(k.type).toBe(type);
      expect(checkShape(k), id).toEqual([]);
      const items = s1();
      expect(items.findIndex((i) => i.id === k.source), id).toBeLessThan(items.findIndex((i) => i.id === id));
    }
    expect(buildsOk(s1().filter((i) => i.kind === 'check'))).toBe(true);
    expect(bareModelCards(s1().filter((i) => i.kind === 'check'))).toEqual([]); // each Card also has a plain Check, for Review
  });

  it('the new items come after every older item of s1, so a saved place in s1 still points at the same item', () => {
    const ids = s1().map((i) => i.id);
    expect(ids.slice(-9)).toEqual(['s1c8', 's1k8', 's1k11', 's1c9', 's1k9', 's1k12', 's1c10', 's1k10', 's1k13']);
  });

  it('the Tweak is right by its own Model: twice the time beats twice the amount', () => {
    const k = C.item('s1', 's1k9');
    const run = (monthly, years) => E.runModel('compound', { ...k.params, monthly, years }).end;
    expect(k.answer).toBe(1);
    expect(run(100, 40)).toBeGreaterThan(run(200, 20));
    // and the slider ranges reach both changes
    const [m, y] = k.inputs;
    expect(m.max).toBeGreaterThanOrEqual(200);
    expect(y.max).toBeGreaterThanOrEqual(40);
  });

  it('the Build starts short of its goal, and its answer (the floor spent, the rest invested) meets it', () => {
    const k = C.item('s1', 's1k10');
    const out = (split) => E.runModel('paycheck', { income: k.income, years: k.years, rate: k.rate, ...split });
    expect(out(k.start)[k.goal.key]).toBeLessThan(k.goal.min);
    expect(k.answer).toEqual({ cash: 0, invest: 1000 });
    expect(out(k.answer)[k.goal.key]).toBeGreaterThanOrEqual(k.goal.min);
    expect(E.judge(k, k.start)).toBe(false);
    expect(E.judge(k, { cash: 0, invest: 300 })).toBe(true); // the least that meets it, as the explanation says
    expect(E.judge(k, { cash: 0, invest: 200 })).toBe(false);
  });

  it('the Draw answer is the real line of its Model, read from the engine', () => {
    const k = C.item('s1', 's1k8');
    expect(k.answer).toEqual([0, 6801, 15528, 26729, 41103, 59551, 83226]);
    expect(k.answer[k.answer.length - 1]).toBeLessThanOrEqual(k.max);
  });

  it('the Card texts state what the Checks ask (the numbers of the Models)', () => {
    expect(C.item('s1', 's1c8').text.en).toContain('€83k');
    expect(C.item('s1', 's1c8').text.en).toContain('€36k');
    expect(C.item('s1', 's1c9').text.en).toContain('€153k');
    expect(C.item('s1', 's1c9').text.en).toContain('€82k');
  });
});

describe('Content shape of the Model kinds', () => {
  const tweak = () => JSON.parse(JSON.stringify(C.item('s1', 's1k9')));
  const build = () => JSON.parse(JSON.stringify(C.item('s1', 's1k10')));
  const draw = () => ({ ...JSON.parse(JSON.stringify(C.item('s1', 's1k8'))) });

  it('rejects an unknown Model, an input the Model does not read, and a Tweak with no options', () => {
    expect(checkShape({ ...tweak(), model: 'lottery' }).join()).toContain('model must be one of');
    expect(checkShape({ ...tweak(), inputs: [{ key: 'luck', label: { en: 'L', fa: 'ل' }, min: 0, max: 1, step: 1, start: 0 }] }).join()).toContain('not an input');
    expect(checkShape({ ...tweak(), options: [] }).join()).toContain('3+ options');
  });

  it('rejects a Build whose start leaves less than the floor to spend, or whose goal is not an output', () => {
    expect(checkShape({ ...build(), start: { cash: 600, invest: 500 } }).join()).toContain('leaving the floor');
    expect(checkShape({ ...build(), goal: { key: 'luck', min: 1 } }).join()).toContain('goal needs a key');
    expect(checkShape({ ...build(), goal: { key: 'spend', min: 1 } }).join()).toContain('goal needs a key'); // more money in never raises spend
    expect(checkShape({ ...build(), floor: 2500 }).join()).toContain('income > floor');
  });

  it('rejects a Draw with falling xs or a tolerance that is not a share', () => {
    expect(checkShape({ ...draw(), xs: [0, 10, 5] }).join()).toContain('rising');
    expect(checkShape({ ...draw(), tolerance: 2 }).join()).toContain('tolerance');
  });

  it('allows at most one Build in a Station', () => {
    expect(buildsOk([build(), tweak()])).toBe(true);
    expect(buildsOk([build(), { ...build(), id: 'x' }])).toBe(false);
  });
});

describe('Tweak the inputs (s1k9)', () => {
  it('a right answer is graded as a Tap-one: Combo up and Coins paid', () => {
    let s = upTo(start(), 's1', 's1k9', 3);
    const coins = s.coins;
    s = R(s, { type: 'ANSWER', value: 1, at: 1000 });
    expect(s.phase).toBe('correct');
    expect(s.combo).toBe(4);
    expect(s.coins - coins).toBe(E.comboPay(4));
  });

  it('a wrong answer costs a Heart, resets the Combo, shows the Hint, and sends the Card to Review tomorrow', () => {
    let s = upTo(start(true), 's1', 's1k9', 3);
    s = R(s, { type: 'ANSWER', value: 0, at: 1000 });
    expect(s.phase).toBe('check');
    expect(s.hint).toBe(true);
    expect(s.hearts.n).toBe(4);
    expect(s.combo).toBe(0);
    expect(s.returns).toContain('s1c9');
    expect(s.deck.s1c9).toMatchObject({ due: DAY + 1, box: 0, missed: true });
  });

  it('is never asked in Review or a Recap: its Card is asked there with a plain kind', () => {
    let s = upTo(start(), 's1', 's1k9');
    s = R(s, { type: 'ANSWER', value: 2, at: 1000 });
    expect(s.deck.s1c9.check).toMatchObject({ id: 's1k12', type: 'tf' });
    s = R(s, { type: 'BACK_TO_PATH' }, { type: 'TICK', value: DAY + 1, roll: 0 }, { type: 'OPEN_REVIEW' });
    expect(s.review.ids).toContain('s1c9');
    expect(recapTypes()).not.toContain('tweak');
  });

  it('may be a Fare question', () => {
    expect(farePool().has('s1k9')).toBe(true);
  });

  it('the screen has a live Model: a labelled slider per input, a chart, the numbers, then the options', () => {
    const s = upTo(start(), 's1', 's1k9');
    const h = html(s);
    expect(h).toMatch(/<input type="range"[^>]*data-tweak="monthly"[^>]*min="50" max="400" step="50" value="100"/);
    expect(h).toMatch(/data-tweak="years"[^>]*value="20"/);
    expect(h).toContain('<svg class="chart"');
    expect(h).toContain('€41,103'); // 100 a month for 20 years at 5 percent
    expect(h).toContain(q({ type: 'ANSWER', value: 1 }));
    expect(h).toContain(C.ui.en.modelHelp);
  });

  it('after the answer, the explanation shows and the options lock', () => {
    const s = R(upTo(start(), 's1', 's1k9'), { type: 'ANSWER', value: 1, at: 1000 });
    const h = html(s);
    expect(h).toContain('the extra years give the growth time to grow');
    expect(h).not.toContain(q({ type: 'ANSWER', value: 0 }));
  });
});

describe('Build it, then run it (s1k10)', () => {
  const k = () => C.item('s1', 's1k10');

  it('a first run that meets the goal is right: Combo up, Coins paid, the run kept to show', () => {
    let s = upTo(start(), 's1', 's1k10', 2);
    const coins = s.coins;
    s = R(s, { type: 'ANSWER', value: { cash: 0, invest: 400 }, at: 1000 });
    expect(s.phase).toBe('correct');
    expect(s.combo).toBe(3);
    expect(s.coins - coins).toBe(E.comboPay(3));
    expect(s.build).toMatchObject({ id: 's1k10', runs: 1, split: { cash: 0, invest: 400 } });
    expect(Math.round(s.build.out.growth)).toBe(14113);
    expect(s.events).toEqual(expect.arrayContaining(['built', 'correct']));
  });

  it('a first run short of the goal is one wrong answer: one Heart, Combo reset, revealed at once, the Card due tomorrow', () => {
    let s = upTo(start(true), 's1', 's1k10', 4);
    s = R(s, { type: 'ANSWER', value: k().start, at: 1000 });
    expect(s.phase).toBe('revealed');
    expect(s.hearts.n).toBe(4);
    expect(s.combo).toBe(0);
    expect(s.tally.seen.s1k10).toBe(false);
    expect(s.deck.s1c10).toMatchObject({ due: DAY + 1, box: 0, missed: true, check: { id: 's1k13', type: 'tf' } });
  });

  it('runs again without cost; only the first run is graded', () => {
    let s = upTo(start(true), 's1', 's1k10');
    s = R(s, { type: 'ANSWER', value: k().start, at: 1000 });
    const before = { coins: s.coins, hearts: s.hearts.n, combo: s.combo, phase: s.phase };
    s = R(s, { type: 'BUILD_RUN', value: { cash: 0, invest: 1000 } });
    expect(s.build.runs).toBe(2);
    expect(s.build.split).toEqual({ cash: 0, invest: 1000 });
    expect({ coins: s.coins, hearts: s.hearts.n, combo: s.combo, phase: s.phase }).toEqual(before);
    expect(s.events).toEqual(['built']);
    expect(s.tally.seen.s1k10).toBe(false);
    // and a right first run cannot be paid twice
    let t = upTo(start(), 's1', 's1k10');
    t = R(t, { type: 'ANSWER', value: { cash: 0, invest: 300 }, at: 1000 });
    const coins = t.coins;
    t = R(t, { type: 'BUILD_RUN', value: { cash: 0, invest: 500 } }, { type: 'ANSWER', value: { cash: 0, invest: 500 } });
    expect(t.coins).toBe(coins);
    expect(t.build.runs).toBe(2);
  });

  it('a split that leaves less than the floor to spend, or is off the step, is not run', () => {
    const s = upTo(start(), 's1', 's1k10');
    for (const v of [{ cash: 600, invest: 500 }, { cash: 0, invest: 150 }, { cash: -100, invest: 300 }, null, 'all']) {
      const n = R(s, { type: 'ANSWER', value: v, at: 1000 });
      expect(n.phase, JSON.stringify(v)).toBe('check');
      expect(n.build).toBeNull();
    }
    expect(R(s, { type: 'BUILD_RUN', value: { cash: 0, invest: 400 } }).build).toBeNull(); // no free run before the graded one
  });

  it('a Lesson with a Build missed on its first run is not clean', () => {
    let s = upTo(start(), 's1', 's1k10');
    s = finishLesson(R(s, { type: 'ANSWER', value: k().start, at: 1000 }));
    expect(s.end.clean).toBe(false);
  });

  it('is not asked again on the Return of its Card, nor in the Fare, Review or a Recap', () => {
    let s = upTo(start(), 's1', 's1k10');
    s = R(s, { type: 'ANSWER', value: k().start, at: 1000 });
    const seen = [];
    for (let guard = 0; guard < 20 && s.phase !== 'fare'; guard++) { seen.push(s.current); s = s.phase === 'check' ? R(s, { type: 'ANSWER', value: C.item('s1', s.current).answer }) : R(s, { type: 'CONTINUE' }); }
    // the Card Returns after the first pass, with its plain Check and without the Build
    expect(seen.filter((id, i) => id !== seen[i - 1])).toEqual(['s1k10', 's1k13', 's1c10', 's1k13']);
    expect(farePool().has('s1k10')).toBe(false);
    expect(recapTypes()).not.toContain('build');
  });

  it('the screen: steppers that keep the floor, the goal, and a Run button that sends the split', () => {
    let s = upTo(start(), 's1', 's1k10');
    let h = html(s);
    expect(h).toContain(q({ type: 'UI_BUILD_STEP', value: { key: 'invest', d: 1 } }));
    expect(h).toContain(q({ type: 'ANSWER', value: { cash: 300, invest: 100 } }));
    expect(h).toContain('Run 10 years');
    expect(h).toContain('Growth of at least €10,000');
    s = R(s, { type: 'ANSWER', value: { cash: 0, invest: 400 }, at: 1000 });
    h = html(s);
    expect(h).toContain('data-build-result');
    expect(h).toContain('€62,113'); // invested after 10 years
    expect(h).toContain(C.ui.en.buildAgain);
    expect(h).toContain(C.ui.en.buildFree);
  });

  it('a stepper never lets spending drop below the floor', () => {
    const s = upTo(start(), 's1', 's1k10');
    html(s);
    for (let i = 0; i < 12; i++) FI.render.handleUi({ type: 'UI_BUILD_STEP', value: { key: 'invest', d: 1 } });
    const h = html(s);
    // 300 cash and 700 invested leave 1,000 to spend: the plus buttons are off
    expect(h).toContain(q({ type: 'ANSWER', value: { cash: 300, invest: 700 } }));
    expect(h).not.toContain(q({ type: 'UI_BUILD_STEP', value: { key: 'invest', d: 1 } }));
    expect(h).not.toContain(q({ type: 'UI_BUILD_STEP', value: { key: 'cash', d: 1 } }));
  });
});

describe('Draw the line (s1k8)', () => {
  const k = () => C.item('s1', 's1k8');
  const line = (last) => [0, 5000, 12000, 20000, 30000, 45000, last];

  it('a last point within 25 percent of the real one is right: Combo up and Coins paid', () => {
    let s = upTo(start(), 's1', 's1k8', 1);
    const coins = s.coins;
    s = R(s, { type: 'ANSWER', value: line(70000), at: 1000 }); // 16 percent low
    expect(s.phase).toBe('correct');
    expect(s.combo).toBe(2);
    expect(s.coins - coins).toBe(E.comboPay(2));
    expect(s.drawn).toEqual(line(70000));
    expect(s.events).toEqual(expect.arrayContaining(['drawn', 'correct']));
  });

  it('a last point outside it costs nothing: no Heart, Combo kept, the Lesson still clean, the Card due tomorrow', () => {
    let s = upTo(start(true), 's1', 's1k8', 3);
    s = R(s, { type: 'ANSWER', value: line(40000), at: 1000 });
    expect(s.phase).toBe('guessed');
    expect(s.hearts.n).toBe(5);
    expect(s.combo).toBe(3);
    expect(s.events).not.toContain('wrong');
    expect(s.tally.seen.s1k8).toBeUndefined();
    expect(s.returns).not.toContain('s1c8');
    expect(s.deck.s1c8).toMatchObject({ due: DAY + 1, box: 0, check: { id: 's1k11', type: 'tf' } });
    expect(finishLesson(s).end.clean).toBe(true);
  });

  it('only a full line of numbers in the chart range is an answer', () => {
    const s = upTo(start(), 's1', 's1k8');
    for (const v of [line(83226).slice(1), [...line(83226).slice(0, 6), null], line(200000), [...line(83226).slice(0, 6), -1], 83226]) {
      expect(R(s, { type: 'ANSWER', value: v }).phase, JSON.stringify(v)).toBe('check');
    }
  });

  it('costs no Heart, so it is answered even with no Hearts left', () => {
    let s = upTo(start(true), 's1', 's1k8');
    s = { ...s, hearts: { ...s.hearts, n: 0 } };
    s = R(s, { type: 'ANSWER', value: line(10000), at: 1000 });
    expect(s.heartWall).toBeFalsy();
    expect(s.phase).toBe('guessed');
  });

  it('is never a Fare question and never in Review or a Recap', () => {
    expect(farePool().has('s1k8')).toBe(false);
    expect(recapTypes()).not.toContain('draw');
  });

  it('the screen: a chart with one keyboard point per year after the first, and a lock that waits for every point', () => {
    const s = upTo(start(), 's1', 's1k8');
    const h = html(s);
    expect(h).toContain('role="group" aria-label="Chart to draw on"');
    expect(h.match(/data-draw-pt="\d"/g)).toHaveLength(6);
    expect(h).toMatch(/data-draw-pt="1" tabindex="0" role="slider"/);
    expect(h).toContain('Year 5: not set yet. Use the arrow keys to set it.');
    expect(h).toMatch(/data-draw-lock\s+disabled>Set every point first/);
  });

  it('after the lock: the real line over the player\'s, both end values, and the explanation', () => {
    const s = R(upTo(start(), 's1', 's1k8'), { type: 'ANSWER', value: line(40000), at: 1000 });
    const h = html(s);
    expect(h).toContain('class="real" pathLength="1"');
    expect(h).toContain('€40,000');
    expect(h).toContain('€83,226');
    expect(h).toContain('The last ten years add more than the first twenty');
    expect(h).toContain(C.ui.en.drawFar);
    expect(h).not.toContain('data-draw-pt');
  });

  it('mirrors in Persian: the first year is on the right, and the chart text stays left to right', () => {
    let s = upTo(start(), 's1', 's1k8');
    const xOf = (h, i) => +h.match(new RegExp(`data-draw-pt="${i}"[^>]*cx="([\\d.]+)"`))[1];
    const en = html(s);
    s = R(s, { type: 'SET_MODE', value: 'FA' });
    const fa = html(s);
    expect(xOf(en, 1)).toBeLessThan(xOf(en, 6));
    expect(xOf(fa, 1)).toBeGreaterThan(xOf(fa, 6));
    expect(fa).toContain('direction="ltr"');
    // the grid lines span the mirrored plot: from the right margin to the y labels on the right
    expect(en).toContain('class="gl" x1="44" x2="310"');
    expect(fa).toContain('class="gl" x1="10" x2="276"');
    expect(fa).not.toContain('class="gl" x1="44"');
    expect(fa).toContain('سال ۵: هنوز گذاشته نشده');
  });
});

describe('Saved progress', () => {
  it('no new durable key: the Draw and Build state is never saved', () => {
    expect(E.DURABLE).not.toContain('drawn');
    expect(E.DURABLE).not.toContain('build');
    const s = R(upTo(start(), 's1', 's1k10'), { type: 'ANSWER', value: { cash: 0, invest: 400 }, at: 1000 });
    const st = fakeStorage();
    FI.store.save(st, s);
    const saved = FI.store.load(st);
    expect(saved.build).toBeUndefined();
    expect(saved.drawn).toBeUndefined();
  });

  it('a save from before this task loads without loss, also with Basics s1 lit', () => {
    const old = fs.readFileSync(path.join(here, 'fixtures', 'save-before-b29.json'), 'utf8');
    const before = JSON.parse(old);
    const storage = fakeStorage();
    storage.setItem('fi-roadmap-v1', old);
    const s = E.reduce(E.initial(), { type: 'HYDRATE', value: FI.store.load(storage) }, C);
    expect(before.lit.s1).toBe(true);
    for (const key of ['lit', 'farePassed', 'coins', 'awarded', 'rings', 'deck', 'streak', 'machine']) expect(s[key], key).toEqual(before[key]);
  });
});
