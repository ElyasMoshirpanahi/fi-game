import { describe, it, expect, beforeAll } from 'vitest';
import { loadModules } from './load.mjs';
import { reducer, fakeStorage } from './helpers.mjs';
import { checkShape } from '../scripts/validate-book-v3.mjs';

// Issue #43: three new kinds of Check. A Guess (s1k7), a Sort (s2k10) and the Sure mark (s1k3, a true/false Check).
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
  // Three other Lessons passed turn hearts on, so a wrong answer in a new Lesson costs one.
  if (hearts) s = R(s, { type: 'HYDRATE', value: { farePassed: { s3: true, s4: true, s5: true }, hearts: { n: 5, at: null, day: DAY } } });
  return s;
};
const sortRight = (k) => k.items.map((i) => ({ type: 'SORT_DROP', value: { item: i.id, bucket: i.bucket } }));
const otherBucket = (k, it) => k.buckets.find((b) => b.id !== it.bucket).id;
// Play a Station up to one Check, answering every Check before it right.
function upTo(s, stationId, checkId, combo = 0) {
  s = R(s, { type: 'OPEN_STATION', value: stationId, at: 1000 });
  let guard = 200;
  while (s.current !== checkId && guard-- > 0) {
    if (s.phase === 'check') {
      const k = C.item(stationId, s.current);
      s = R(s, { type: 'ANSWER', value: k.answer, at: 1000 });
    } else s = R(s, { type: 'CONTINUE' });
  }
  expect(s.current).toBe(checkId);
  expect(s.phase).toBe('check');
  return combo ? { ...s, combo } : s;
}
// Play the open Station to the end of its Fare, every answer right.
function finishLesson(s) {
  let guard = 400;
  while (s.phase !== 'fare-passed' && guard-- > 0) {
    if (s.phase === 'check' || s.phase === 'fare') {
      const k = C.item(s.stationId, s.current);
      s = k.type === 'sort' ? R(s, ...sortRight(k)) : R(s, { type: 'ANSWER', value: k.answer, at: 2000 });
    } else s = R(s, { type: 'CONTINUE' });
  }
  return s;
}

describe('Guess first (s1k7)', () => {
  const k = () => C.item('s1', 's1k7');

  it('is a Guess on the 25x Card, with a slider range that holds the answer', () => {
    expect(k()).toMatchObject({ type: 'guess', source: 's1c5', answer: 750000, tolerance: 0.1 });
    expect(checkShape(k())).toEqual([]);
  });

  it('a guess within the tolerance is a right answer: Combo up and Coins paid', () => {
    let s = upTo(start(), 's1', 's1k7', 3);
    const coins = s.coins;
    s = R(s, { type: 'ANSWER', value: 800000, at: 1000 }); // 6.7 percent off
    expect(s.phase).toBe('correct');
    expect(s.combo).toBe(4);
    expect(s.coins - coins).toBe(E.comboPay(4));
    expect(s.guess).toBe(800000);
    expect(s.events).toEqual(expect.arrayContaining(['correct', 'guessed']));
  });

  it('a guess outside the tolerance is neither right nor wrong: no Heart lost, Combo kept, not in the Deck as a miss count', () => {
    let s = upTo(start(true), 's1', 's1k7', 3);
    expect(E.heartsOn(s)).toBe(true);
    s = R(s, { type: 'ANSWER', value: 300000, at: 1000 });
    expect(s.phase).toBe('guessed');
    expect(s.hearts.n).toBe(5);
    expect(s.combo).toBe(3);
    expect(s.events).not.toContain('wrong');
    expect(s.tally.seen.s1k7).toBeUndefined();
    expect(s.tally.missed).not.toContain('s1c5');
    expect(s.returns).not.toContain('s1c5'); // it does not come back in this Lesson
  });

  it('a guess outside the tolerance makes its Card due in Review the next day, with no Guess to ask there', () => {
    let s = upTo(start(), 's1', 's1k7');
    s = R(s, { type: 'ANSWER', value: 1500000, at: 1000 });
    expect(s.deck.s1c5).toMatchObject({ due: DAY + 1, box: 0, check: null });
    s = R(s, { type: 'BACK_TO_PATH' }, { type: 'TICK', value: DAY + 1, roll: 0 }, { type: 'OPEN_REVIEW' });
    expect(s.review.ids).toContain('s1c5');
  });

  it('a Lesson with a guess far off still ends clean', () => {
    let s = upTo(start(), 's1', 's1k7');
    s = finishLesson(R(s, { type: 'ANSWER', value: 0, at: 1000 }));
    expect(s.end.clean).toBe(true);
  });

  it('a right Guess counts towards a clean Lesson like any right answer', () => {
    let s = upTo(start(), 's1', 's1k7');
    s = finishLesson(R(s, { type: 'ANSWER', value: 750000, at: 1000 }));
    expect(s.end.clean).toBe(true);
    expect(s.end.right).toBe(s.end.total);
  });

  it('is never a Fare question, and a Recap never asks it', () => {
    // Fail the Fare again and again: its rotation walks the whole pool, and the Guess is never in it.
    let s = R(start(), { type: 'OPEN_STATION', value: 's1', at: 1000 });
    const asked = new Set();
    for (let round = 0; round < 6; round++) {
      let guard = 200;
      while (s.phase !== 'fare' && guard-- > 0) s = s.phase === 'check' ? R(s, { type: 'ANSWER', value: C.item('s1', s.current).answer }) : R(s, { type: 'CONTINUE' });
      s.fare.questions.forEach((id) => asked.add(id));
      const k = C.item('s1', s.current);
      s = R(s, { type: 'ANSWER', value: k.type === 'tf' ? !k.answer : (k.answer + 1) % k.options.length });
      while (s.phase === 'fare') s = R(s, { type: 'ANSWER', value: C.item('s1', s.current).answer });
      s = R(s, { type: 'CONTINUE' });
    }
    expect(asked.has('s1k7')).toBe(false);
    expect(asked.size).toBe(C.station('s1').items.filter((i) => i.kind === 'check' && !['guess', 'draw', 'build'].includes(i.type)).length); // issue #44: no Draw or Build either
    // and no Recap holds it
    let r = R(start(), { type: 'HYDRATE', value: { farePassed: { s1: true, s2: true, s3: true, s4: true, s5: true, s6: true }, lit: { s1: true } } });
    for (const sec of C.sections.filter((x) => x.runs.includes('s1'))) {
      r = R(r, { type: 'OPEN_RECAP', value: sec.id });
      if (r.review) expect(Object.values(r.review.pool).map((e) => e.check.type)).not.toContain('guess');
    }
  });

  it('only a number is a guess', () => {
    const s = upTo(start(), 's1', 's1k7');
    expect(R(s, { type: 'ANSWER', value: '750000' }).phase).toBe('check');
    expect(R(s, { type: 'ANSWER', value: null }).phase).toBe('check');
  });

  it('the screen has a labelled slider and a Lock button, and after the lock shows the real number and the explanation', () => {
    let s = upTo(start(), 's1', 's1k7');
    let h = html(s);
    expect(h).toMatch(/<input type="range"[^>]*data-guess[^>]*aria-label="[^"]+"/);
    expect(h).toContain('min="0" max="1500000" step="25000" value="300000"');
    expect(h).toContain(C.ui.en.guessLock);
    s = R(s, { type: 'ANSWER', value: 300000, at: 1000 });
    h = html(s);
    expect(h).toContain('data-countup="750000"');
    expect(h).toContain(C.ui.en.guessFar);
    expect(h).toContain('25 times €30k is €750k');
    expect(h).toContain(q({ type: 'CONTINUE' }));
  });
});

describe('Sort into buckets (s2k10)', () => {
  const k = () => C.item('s2', 's2k10');

  it('has 3 buckets and 6 items, and its answer is the bucket of each item', () => {
    expect(k().buckets.length).toBe(3);
    expect(k().items.length).toBe(6);
    expect(k().answer).toEqual(Object.fromEntries(k().items.map((i) => [i.id, i.bucket])));
    expect(checkShape(k())).toEqual([]);
  });

  it('every item placed with no miss is a right answer: Combo up and Coins paid', () => {
    let s = upTo(start(), 's2', 's2k10', 2);
    const coins = s.coins;
    const drops = sortRight(k());
    s = R(s, ...drops.slice(0, -1));
    expect(s.phase).toBe('check');
    expect(s.sort.last.ok).toBe(true);
    s = R(s, drops[drops.length - 1]);
    expect(s.phase).toBe('correct');
    expect(s.combo).toBe(3);
    expect(s.coins - coins).toBe(E.comboPay(3));
  });

  it('a wrong drop counts a miss and the item stays to be placed', () => {
    let s = upTo(start(), 's2', 's2k10');
    const it = k().items[0];
    s = R(s, { type: 'SORT_DROP', value: { item: it.id, bucket: otherBucket(k(), it) } });
    expect(s.sort).toMatchObject({ miss: 1, placed: {}, last: { item: it.id, ok: false } });
    expect(s.phase).toBe('check');
    expect(s.events).toContain('sort-miss');
  });

  it('two misses are one wrong answer: one Heart, the Combo reset, revealed when the last item is placed', () => {
    let s = upTo(start(true), 's2', 's2k10', 4);
    const [a, b] = k().items;
    s = R(s, { type: 'SORT_DROP', value: { item: a.id, bucket: otherBucket(k(), a) } }, { type: 'SORT_DROP', value: { item: b.id, bucket: otherBucket(k(), b) } });
    expect(s.hearts.n).toBe(5); // nothing is judged before every item is placed
    s = R(s, ...sortRight(k()));
    expect(s.phase).toBe('revealed');
    expect(s.hearts.n).toBe(4);
    expect(s.combo).toBe(0);
    expect(s.tally.seen.s2k10).toBe(false);
    expect(s.returns).toContain('s2c5');
  });

  it('a Lesson with a missed Sort is not clean, and the Card is due in Review the next day', () => {
    let s = upTo(start(), 's2', 's2k10');
    const a = k().items[0];
    s = R(s, { type: 'SORT_DROP', value: { item: a.id, bucket: otherBucket(k(), a) } }, ...sortRight(k()));
    expect(s.deck.s2c5).toMatchObject({ due: DAY + 1, box: 0, missed: true });
    expect(s.deck.s2c5.check).toMatchObject({ id: 's2k10', type: 'sort', options: null });
    s = finishLesson(s);
    expect(s.end.clean).toBe(false);
  });

  it('a Lesson with every Sort drop right stays clean', () => {
    let s = upTo(start(), 's2', 's2k10');
    s = finishLesson(R(s, ...sortRight(k())));
    expect(s.end.clean).toBe(true);
  });

  it('ignores a placed item, an unknown item or bucket, and a drop outside a Sort', () => {
    let s = upTo(start(), 's2', 's2k10');
    const a = k().items[0];
    s = R(s, { type: 'SORT_DROP', value: { item: a.id, bucket: a.bucket } });
    expect(R(s, { type: 'SORT_DROP', value: { item: a.id, bucket: otherBucket(k(), a) } }).sort.miss).toBe(0);
    expect(R(s, { type: 'SORT_DROP', value: { item: 'nope', bucket: a.bucket } }).sort.miss).toBe(0);
    expect(R(s, { type: 'SORT_DROP', value: { item: k().items[1].id, bucket: 'nope' } }).sort.miss).toBe(0);
    const other = upTo(start(), 's1', 's1k3');
    expect(R(other, { type: 'SORT_DROP', value: { item: a.id, bucket: a.bucket } }).sort).toBeNull();
  });

  it('in Review it is asked again in full, and moves the Card up the ladder when right', () => {
    let s = upTo(start(), 's2', 's2k10');
    const a = k().items[0];
    s = R(s, { type: 'SORT_DROP', value: { item: a.id, bucket: otherBucket(k(), a) } }, ...sortRight(k()));
    s = R(s, { type: 'BACK_TO_PATH' }, { type: 'TICK', value: DAY + 1, roll: 0 }, { type: 'OPEN_REVIEW' });
    while (s.review.ids[s.review.index] !== 's2c5') s = R(s, { type: 'REVIEW_NEXT' }, { type: 'REVIEW_RATE', value: 'knew' }, { type: 'REVIEW_NEXT' });
    s = R(s, { type: 'REVIEW_NEXT' });
    expect(s.review.phase).toBe('check');
    expect(html(s)).toContain(q({ type: 'UI_SORT_PICK', value: a.id }));
    s = R(s, ...sortRight(k()));
    expect(s.review).toMatchObject({ phase: 'result', ok: true });
    expect(s.deck.s2c5).toMatchObject({ box: 1, due: DAY + 1 + E.LADDER[1] });
  });

  it('a saved Deck holding a Sort loads back without loss', () => {
    let s = upTo(start(), 's2', 's2k10');
    const a = k().items[0];
    s = R(s, { type: 'SORT_DROP', value: { item: a.id, bucket: otherBucket(k(), a) } }, ...sortRight(k()), { type: 'BACK_TO_PATH' });
    const st = fakeStorage();
    expect(FI.store.save(st, s)).toBe(true);
    const back = R(E.initial(), { type: 'HYDRATE', value: FI.store.load(st) });
    expect(back.deck.s2c5).toEqual(s.deck.s2c5);
    expect(E.badKeys(JSON.parse(JSON.stringify({ deck: s.deck })))).toEqual([]);
  });
});

describe('Say how sure (s1k3)', () => {
  const k = () => C.item('s1', 's1k3');

  it('s1k3 asks the Sure mark', () => {
    expect(k()).toMatchObject({ type: 'tf', sure: true });
    expect(checkShape(k())).toEqual([]);
  });

  it('the answer buttons are locked until sure or not sure is marked', () => {
    let s = upTo(start(), 's1', 's1k3');
    let h = html(s);
    expect(h).toContain(q({ type: 'SURE', value: true }));
    expect(h).toContain(q({ type: 'SURE', value: false }));
    expect(h).not.toContain(q({ type: 'ANSWER', value: false }));
    s = R(s, { type: 'SURE', value: false });
    h = html(s);
    expect(h).toContain(q({ type: 'ANSWER', value: false }));
    expect(h).toMatch(/aria-pressed="true"[^>]*>Not sure</);
  });

  it('sure and right pays 2 more Coins, and counts in the Combo', () => {
    let s = upTo(start(), 's1', 's1k3', 1);
    const coins = s.coins;
    s = R(s, { type: 'SURE', value: true }, { type: 'ANSWER', value: false });
    expect(s.phase).toBe('correct');
    expect(s.combo).toBe(2);
    expect(s.coins - coins).toBe(E.comboPay(2) + E.SURE_PAY);
    expect(s.events).toContain('sure-paid');
  });

  it('sure and wrong loses nothing extra: one Heart, as any wrong answer, and the Card goes back to the first step', () => {
    let s = upTo(start(true), 's1', 's1k3', 3);
    const coins = s.coins;
    s = R(s, { type: 'SURE', value: true }, { type: 'ANSWER', value: true, at: 1000 });
    expect(s.hearts.n).toBe(4);
    expect(s.coins).toBe(coins);
    expect(s.combo).toBe(0);
    expect(s.deck.s1c3).toMatchObject({ box: 0, due: DAY + 1 });
  });

  it('not sure and right pays as normal; not sure and wrong is a normal wrong answer', () => {
    let s = upTo(start(), 's1', 's1k3', 1);
    const coins = s.coins;
    const right = R(s, { type: 'SURE', value: false }, { type: 'ANSWER', value: false });
    expect(right.coins - coins).toBe(E.comboPay(2));
    const wrong = R(s, { type: 'SURE', value: false }, { type: 'ANSWER', value: true });
    const plain = R(s, { type: 'ANSWER', value: true });
    expect(wrong.hearts).toEqual(plain.hearts);
    expect(wrong.deck).toEqual(plain.deck);
    expect(wrong.combo).toBe(plain.combo);
  });

  it('the mark is fixed after the first answer', () => {
    let s = upTo(start(), 's1', 's1k3');
    s = R(s, { type: 'SURE', value: true }, { type: 'ANSWER', value: true });
    expect(s.hint).toBe(true);
    expect(R(s, { type: 'SURE', value: false }).sure).toBe(true);
  });

  it('a Check without the Sure mark ignores SURE', () => {
    const s = upTo(start(), 's1', 's1k4');
    expect(R(s, { type: 'SURE', value: true }).sure).toBeNull();
  });

  it('a Lesson with a Sure mark is clean when the answers were right, and its end shows "Sure N times, right M"', () => {
    let s = upTo(start(), 's1', 's1k3');
    s = finishLesson(R(s, { type: 'SURE', value: true }, { type: 'ANSWER', value: false }));
    expect(s.end.clean).toBe(true);
    expect(s.end.sure).toEqual({ n: 1, m: 1 });
    expect(html(s)).toContain('Sure 1 times, right 1');
  });

  it('a Lesson where the mark was never asked shows no Sure line', () => {
    let s = R(start(), { type: 'OPEN_STATION', value: 's3', at: 1000 });
    s = finishLesson(s);
    expect(s.end.sure).toBeNull();
    expect(html(s)).not.toContain('Sure ');
  });

  // Review: the Card of s1k3 in the Deck at step 2 (box 1).
  function inReview(sure) {
    let s = upTo(start(), 's1', 's1k3');
    s = R(s, { type: 'ANSWER', value: true }, { type: 'ANSWER', value: false }, { type: 'BACK_TO_PATH' });
    s.deck.s1c3.box = 1; s.deck.s1c3.due = DAY;
    s = R(s, { type: 'OPEN_REVIEW' });
    while (s.review.ids[s.review.index] !== 's1c3') s = R(s, { type: 'REVIEW_NEXT' }, { type: 'REVIEW_RATE', value: 'knew' }, { type: 'REVIEW_NEXT' });
    s = R(s, { type: 'REVIEW_NEXT' });
    expect(s.review.phase).toBe('check');
    expect(s.deck.s1c3.check.sure).toBe(true);
    return sure === null ? s : R(s, { type: 'SURE', value: sure });
  }

  it('in Review, not sure and right moves the Card up one step less than normal', () => {
    const s = R(inReview(false), { type: 'REVIEW_ANSWER', value: false });
    expect(s.review.ok).toBe(true);
    expect(s.deck.s1c3).toMatchObject({ box: 1, due: DAY + E.LADDER[1] });
  });

  it('in Review, sure and right moves the Card up one step and pays 2 more Coins', () => {
    const before = inReview(true);
    const s = R(before, { type: 'REVIEW_ANSWER', value: false });
    expect(s.deck.s1c3).toMatchObject({ box: 2, due: DAY + E.LADDER[2] });
    expect(s.coins - before.coins).toBe(1 + E.SURE_PAY);
  });

  it('in Review, sure and wrong sends the Card back to the first step', () => {
    const s = R(inReview(true), { type: 'REVIEW_ANSWER', value: true });
    expect(s.deck.s1c3).toMatchObject({ box: 0, due: DAY + 1 });
  });

  it('in Review the answer buttons wait for the mark', () => {
    const s = inReview(null);
    expect(html(s)).not.toContain(q({ type: 'REVIEW_ANSWER', value: false }));
    expect(html(R(s, { type: 'SURE', value: true }))).toContain(q({ type: 'REVIEW_ANSWER', value: false }));
  });
});

describe('Content shape of the new kinds', () => {
  const guess = { kind: 'check', id: 'x1', type: 'guess', source: 'c1', prompt: { en: 'How much?', fa: 'چقدر؟' }, min: 0, max: 100, step: 5, start: 20, answer: 60, tolerance: 0.1, explain: { en: 'It is 60.', fa: '۶۰ است.' } };
  const sort = {
    kind: 'check', id: 'x2', type: 'sort', source: 'c1', prompt: { en: 'Sort them.', fa: 'مرتب کن.' }, fare: { en: 'Put each one in place.', fa: 'هر کدام را سر جایش بگذار.' },
    buckets: [{ id: 'a', label: { en: 'A', fa: 'الف' } }, { id: 'b', label: { en: 'B', fa: 'ب' } }],
    items: ['i1', 'i2', 'i3', 'i4'].map((id, n) => ({ id, label: { en: id, fa: id }, bucket: n % 2 ? 'b' : 'a', why: { en: 'Because.', fa: 'چون.' } })),
  };

  it('accepts a well-formed Guess, Sort and Sure mark', () => {
    expect(checkShape(guess)).toEqual([]);
    expect(checkShape(sort)).toEqual([]);
    expect(checkShape({ kind: 'check', id: 'x3', type: 'tf', sure: true, source: 'c1', prompt: guess.prompt, answer: true })).toEqual([]);
  });

  it.each([
    ['no explain', { explain: undefined }],
    ['min not below max', { min: 100, max: 100 }],
    ['an answer outside the range', { answer: 120 }],
    ['a start outside the range', { start: -5 }],
    ['a step of zero', { step: 0 }],
    ['a tolerance of 1 or more', { tolerance: 1 }],
    ['a text answer', { answer: '60' }],
    ['a Sure mark', { sure: true }],
  ])('rejects a Guess with %s', (_, change) => {
    expect(checkShape({ ...guess, ...change }).length).toBeGreaterThan(0);
  });

  it.each([
    ['one bucket', { buckets: sort.buckets.slice(0, 1) }],
    ['four buckets', { buckets: ['a', 'b', 'c', 'd'].map((id) => ({ id, label: { en: id, fa: id } })) }],
    ['three items', { items: sort.items.slice(0, 3) }],
    ['seven items', { items: [...sort.items, ...sort.items.slice(0, 3)].map((i, n) => ({ ...i, id: `j${n}` })) }],
    ['an item in no bucket', { items: sort.items.map((i, n) => (n ? i : { ...i, bucket: 'z' })) }],
    ['an item with no why', { items: sort.items.map((i, n) => (n ? i : { ...i, why: undefined })) }],
    ['two items with one id', { items: sort.items.map((i) => ({ ...i, id: 'same' })) }],
    ['an empty bucket', { items: sort.items.map((i) => ({ ...i, bucket: 'a' })) }],
    ['a bucket label in one language', { buckets: [{ id: 'a', label: { en: 'A' } }, sort.buckets[1]] }],
  ])('rejects a Sort with %s', (_, change) => {
    expect(checkShape({ ...sort, ...change }).length).toBeGreaterThan(0);
  });

  it('rejects a Sure mark on an Order Check or a Sure mark that is not true', () => {
    expect(checkShape({ kind: 'check', id: 'x4', type: 'order', sure: true, source: 'c1', prompt: guess.prompt, options: [guess.prompt, guess.prompt], answer: [1, 0] }).length).toBeGreaterThan(0);
    expect(checkShape({ kind: 'check', id: 'x5', type: 'tf', sure: 'yes', source: 'c1', prompt: guess.prompt, answer: true }).length).toBeGreaterThan(0);
  });

  it('every Check of the Basics Stations has a good shape', () => {
    for (const st of C.stations.filter((x) => x.items && !x.book)) for (const k of st.items.filter((i) => i.kind === 'check')) expect(checkShape(k), `${st.id}/${k.id}`).toEqual([]);
  });

  it('each new kind has a sample in Station s1 or s2', () => {
    const ks = ['s1', 's2'].flatMap((id) => C.station(id).items.filter((i) => i.kind === 'check'));
    expect(ks.some((k) => k.type === 'guess')).toBe(true);
    expect(ks.some((k) => k.type === 'sort')).toBe(true);
    expect(ks.some((k) => k.sure)).toBe(true);
  });
});

describe('Review findings on the new kinds', () => {
  it('a Return asks no Sure mark and pays no Sure bonus', () => {
    let s = upTo(start(), 's1', 's1k3');
    s = R(s, { type: 'SURE', value: true }, { type: 'ANSWER', value: true }, { type: 'ANSWER', value: true }); // missed twice: revealed, the Card Returns
    expect(s.phase).toBe('revealed');
    let guard = 200;
    while (!(s.current === 's1k3' && s.phase === 'check') && guard-- > 0) {
      if (s.phase === 'check') { const k = C.item('s1', s.current); s = k.type === 'sort' ? R(s, ...sortRight(k)) : R(s, { type: 'ANSWER', value: k.answer }); } else s = R(s, { type: 'CONTINUE' });
    }
    expect(s.sure).toBeNull();
    expect(html(s)).not.toContain(q({ type: 'SURE', value: true }));
    expect(R(s, { type: 'SURE', value: true }).sure).toBeNull();
    const coins = s.coins;
    s = R(s, { type: 'ANSWER', value: false });
    expect(s.events).not.toContain('sure-paid');
    expect(s.tally.sure).toBe(1);
    expect(s.tally.sureRight).toBe(0);
    expect(s.coins - coins).toBe(E.comboPay(s.combo)); // its first right answer pays the Combo, with no Sure bonus
  });

  it('a Guess far off keeps the step and the flags of a Card already in the Deck', () => {
    let s = R(start(), { type: 'TOGGLE_BOOKMARK', value: { stationId: 's1', cardId: 's1c5' } });
    s.deck.s1c5.box = 2; s.deck.s1c5.due = DAY + 7;
    s = R(upTo(s, 's1', 's1k7'), { type: 'ANSWER', value: 0 });
    expect(s.deck.s1c5).toMatchObject({ box: 2, due: DAY + 1, missed: false, marked: true });
  });

  it('a Guess is answered even with no Hearts left: it can cost none', () => {
    let s = upTo(start(true), 's1', 's1k7');
    s.hearts.n = 0;
    s = R(s, { type: 'ANSWER', value: 0, at: 1000 });
    expect(s.heartWall).toBe(false);
    expect(s.phase).toBe('guessed');
  });

  it('in Review, sure and right on a step already paid by a not-sure answer still pays the Sure bonus once', () => {
    let s = upTo(start(), 's1', 's1k3');
    s = R(s, { type: 'ANSWER', value: true }, { type: 'ANSWER', value: false }, { type: 'BACK_TO_PATH' });
    s.deck.s1c3.box = 1; s.deck.s1c3.due = DAY;
    const ask = (st, sure) => { st = R(st, { type: 'OPEN_REVIEW' }, { type: 'REVIEW_NEXT' }, { type: 'SURE', value: sure }); return R(st, { type: 'REVIEW_ANSWER', value: false }); };
    s = ask(s, false);
    expect(s.deck.s1c3.box).toBe(1);
    s.deck.s1c3.due = DAY; s.reviewed = null;
    const before = s.coins;
    s = ask(s, true);
    expect(s.coins - before).toBe(E.SURE_PAY);
    expect(s.deck.s1c3.box).toBe(2);
  });

  it('a Deck saved before this release (no Sure mark, no Sort) loads without loss', () => {
    const old = {
      s1c1: { stationId: 's1', cardId: 's1c1', text: { en: 'a', fa: 'ب' }, check: { id: 's1k1', type: 'tap', prompt: { en: 'p', fa: 'پ' }, options: [{ en: 'x', fa: 'ی' }, { en: 'y', fa: 'ی' }, { en: 'z', fa: 'ی' }], answer: 1 }, box: 1, due: DAY + 3, missed: true, marked: false },
      s2c1: { stationId: 's2', cardId: 's2c1', text: { en: 'a', fa: 'ب' }, check: { id: 's2k1', type: 'order', prompt: { en: 'p', fa: 'پ' }, options: [{ en: 'x', fa: 'ی' }, { en: 'y', fa: 'ی' }], answer: [1, 0] }, box: 0, due: DAY + 1, missed: true, marked: true },
      s1c5: { stationId: 's1', cardId: 's1c5', text: { en: 'a', fa: 'ب' }, check: null, box: 0, due: DAY + 1, missed: false, marked: true },
    };
    expect(E.badKeys({ deck: old })).toEqual([]);
    const s = R(E.initial(), { type: 'HYDRATE', value: { deck: old } });
    expect(s.deck).toEqual(old);
  });

  it('the validator rejects a Guess whose slider has no stop inside the tolerance', () => {
    const g = { kind: 'check', id: 'x9', type: 'guess', source: 'c1', prompt: { en: 'How much?', fa: 'چقدر؟' }, min: 0, max: 100, step: 50, start: 0, answer: 60, tolerance: 0.1, explain: { en: 'It is 60.', fa: '۶۰ است.' } };
    expect(checkShape(g).join()).toContain('no stop');
    expect(checkShape({ ...g, step: 5 })).toEqual([]);
  });
});
