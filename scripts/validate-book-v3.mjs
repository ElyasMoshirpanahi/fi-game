// Validate a v3 book file (Section > Circles > Lessons > Points) against the content rules.
// Usage: node scripts/validate-book-v3.mjs content/books/v3/b01.json [more files]
// Decisions 30 to 37: tiers high 3 Circles, mid 2, low 1; 3 to 5 Lessons per Circle;
// 10 to 15 Points per Lesson, the first Point framed (why this matters); a Check after
// every 2 to 3 Points; fairness (the correct option is worded in its source Card).
import fs from 'node:fs';

const TIER_CIRCLES = { high: 3, mid: 2, low: 1 };
// Complexity sets Lessons per Circle and Points per Lesson (docs/sizing-complexity.md, owner-approved 2026-11-10).
export const COMPLEXITY = { 1: { lessons: [3, 3], points: [10, 11] }, 2: { lessons: [3, 3], points: [11, 12] }, 3: { lessons: [4, 4], points: [12, 13] }, 4: { lessons: [4, 5], points: [13, 14] }, 5: { lessons: [5, 5], points: [14, 15] } };
const tokens = (s) => s.toLowerCase().replace(/[’']/g, '').split(/[^a-z0-9€%]+/).filter((t) => t.length >= 4 || /^\d+$/.test(t));
const appearsIn = (needle, hay) => { const h = tokens(hay); return tokens(needle).every((t) => h.some((x) => x.startsWith(t.slice(0, 4)))); };
const sentences = (s) => (s.match(/[.!?](\s|$)/g) || []).length;
const isPair = (p) => p && typeof p.en === 'string' && p.en.trim() && typeof p.fa === 'string' && p.fa.trim();
// ---- Spec 3: the length of a tap Check's options must not point at the answer, in either language.
// LENGTH_RATIO: within one Check the longest option may be at most this many times the shortest.
// LENGTH_SLACK: a difference of this many characters or fewer is never a signal (short options such as "€2k" and "€20k").
// RANK_SHARE: across a set of tap Checks (a book, or the Basics Stations) the correct option may be the longest,
//   the shortest, or neither in at most this share of them. Chance is one third; the cap leaves room for a
//   small set while stopping any rule of thumb ("never the longest", "pick the middle one") from paying.
// RANK_MIN_SET: below this many tap Checks a set is too small for shares to mean anything.
export const LENGTH_RATIO = 1.6;
export const LENGTH_SLACK = 8;
export const RANK_SHARE = 0.45;
export const RANK_MIN_SET = 6;
export const LANGS = ['en', 'fa'];
const wellFormedTap = (k) => (k.type === 'tap' || k.type === 'tweak') && Array.isArray(k.options) && k.options.length >= 3 && k.options.every(isPair) && Number.isInteger(k.answer) && k.answer >= 0 && k.answer < k.options.length;
// ---- Issue #43: the shape of every kind of Check, Guess first and Sort into buckets included, and the Sure mark.
// Shape only: fairness (an answer worded in its source Card) is checked by validateBook. Returns a list of errors.
const num = (v) => typeof v === 'number' && Number.isFinite(v);
const uniqueIds = (list) => new Set(list.map((x) => x && x.id)).size === list.length;
export function checkShape(k) {
  const errs = []; const id = (k && k.id) || 'check';
  if (!k || k.kind !== 'check') return [`${id}: kind must be check`];
  if (!isPair(k.prompt)) errs.push(`${id}: prompt must be {en, fa}`);
  if (k.sure !== undefined && (k.sure !== true || !['tap', 'tf'].includes(k.type))) errs.push(`${id}: sure may only be true, on a tap or tf Check`);
  if (k.type === 'tap') {
    if (!Array.isArray(k.options) || k.options.length < 3 || !k.options.every(isPair)) errs.push(`${id}: tap needs 3+ options, each {en, fa}`);
    else if (!Number.isInteger(k.answer) || k.answer < 0 || k.answer >= k.options.length) errs.push(`${id}: answer must be an option index`);
  } else if (k.type === 'tf') {
    if (typeof k.answer !== 'boolean') errs.push(`${id}: tf answer must be boolean`);
  } else if (k.type === 'order') {
    const n = Array.isArray(k.options) ? k.options.length : 0;
    if (n < 2 || !k.options.every(isPair)) errs.push(`${id}: order needs options, each {en, fa}`);
    else if (!Array.isArray(k.answer) || k.answer.length !== n || new Set(k.answer).size !== n || k.answer.some((x) => !Number.isInteger(x) || x < 0 || x >= n)) errs.push(`${id}: order answer must be a permutation of 0..${n - 1}`);
  } else if (k.type === 'guess') {
    if (!['min', 'max', 'step', 'start', 'answer', 'tolerance'].every((f) => num(k[f]))) errs.push(`${id}: guess needs numbers min, max, step, start, answer, tolerance`);
    else {
      if (!(k.min < k.max)) errs.push(`${id}: guess min must be below max`);
      if (!(k.step > 0) || k.step > k.max - k.min) errs.push(`${id}: guess step must be above 0 and fit the range`);
      if (k.start < k.min || k.start > k.max) errs.push(`${id}: guess start must be in the range`);
      if (k.answer < k.min || k.answer > k.max) errs.push(`${id}: guess answer must be in the range`);
      if (!(k.tolerance > 0 && k.tolerance < 1)) errs.push(`${id}: guess tolerance is a share of the answer, above 0 and below 1`);
      else if (k.start >= k.answer * (1 - k.tolerance) && k.start <= k.answer * (1 + k.tolerance)) errs.push(`${id}: guess start must not already count as right`);
      else if (k.step > 0) {
        const lo = Math.min(k.answer * (1 - k.tolerance), k.answer * (1 + k.tolerance)); const hi = Math.max(k.answer * (1 - k.tolerance), k.answer * (1 + k.tolerance));
        const stop = k.min + Math.max(0, Math.ceil((lo - k.min) / k.step - 1e-9)) * k.step;
        if (stop > hi + 1e-9 || stop > k.max) errs.push(`${id}: no stop of the guess slider falls inside the tolerance`);
      }
    }
    if (!isPair(k.explain)) errs.push(`${id}: guess needs an explain {en, fa}`);
    if (k.unit !== undefined && !(isPair(k.unit) && k.unit.en.includes('{n}') && k.unit.fa.includes('{n}'))) errs.push(`${id}: guess unit must be {en, fa}, each with {n}`);
  } else if (k.type === 'sort') {
    const buckets = Array.isArray(k.buckets) ? k.buckets : []; const items = Array.isArray(k.items) ? k.items : [];
    if (buckets.length < 2 || buckets.length > 3) errs.push(`${id}: sort needs 2 or 3 buckets`);
    if (items.length < 4 || items.length > 6) errs.push(`${id}: sort needs 4 to 6 items`);
    if (!buckets.every((b) => b && typeof b.id === 'string' && b.id && isPair(b.label)) || !uniqueIds(buckets)) errs.push(`${id}: each bucket needs its own id and a label {en, fa}`);
    if (!items.every((i) => i && typeof i.id === 'string' && i.id && isPair(i.label) && isPair(i.why)) || !uniqueIds(items)) errs.push(`${id}: each item needs its own id, a label {en, fa} and a why {en, fa}`);
    if (!items.every((i) => i && buckets.some((b) => b && b.id === i.bucket))) errs.push(`${id}: each item must name one of the buckets`);
    else if (!buckets.every((b) => items.some((i) => i.bucket === b.id))) errs.push(`${id}: every bucket needs at least one item`);
  } else if (k.type === 'tweak' || k.type === 'build' || k.type === 'draw') errs.push(...modelShape(k, id));
  else errs.push(`${id}: type must be tap, tf, order, guess, sort, tweak, build or draw`);
  return errs;
}
// ---- Issue #44: Checks that run a Model. Keep MODEL_KEYS in step with MODELS in the engine: the inputs each Model reads and the outputs it gives.
export const MODEL_KEYS = {
  compound: { in: ['monthly', 'years', 'rate'], out: ['end', 'paid', 'growth'] },
  paycheck: { in: ['income', 'cash', 'invest', 'years', 'rate'], out: ['spend', 'cash', 'invested', 'paid', 'growth', 'total'] },
};
const BUILD_GOALS = ['growth', 'invested', 'cash', 'total'];
const isRange = (r) => r && num(r.min) && num(r.max) && num(r.step) && num(r.start) && r.min < r.max && r.step > 0 && r.step <= r.max - r.min && r.start >= r.min && r.start <= r.max;
function modelShape(k, id) {
  const errs = []; const m = MODEL_KEYS[k.model];
  if (!m) return [`${id}: model must be one of ${Object.keys(MODEL_KEYS).join(', ')}`];
  if (!isPair(k.explain)) errs.push(`${id}: ${k.type} needs an explain {en, fa}`);
  if (k.unit !== undefined && !(isPair(k.unit) && k.unit.en.includes('{n}') && k.unit.fa.includes('{n}'))) errs.push(`${id}: unit must be {en, fa}, each with {n}`);
  const params = k.params === undefined ? {} : k.params;
  if (!params || typeof params !== 'object' || Object.entries(params).some(([key, v]) => !m.in.includes(key) || !num(v))) errs.push(`${id}: params must be numbers for inputs of ${k.model}`);
  if (k.type === 'tweak') {
    const inputs = Array.isArray(k.inputs) ? k.inputs : [];
    if (inputs.length < 1 || inputs.length > 3) errs.push(`${id}: tweak needs 1 to 3 inputs`);
    for (const i of inputs) {
      if (!i || !m.in.includes(i.key)) errs.push(`${id}: input ${i && i.key} is not an input of ${k.model}`);
      else if (!isPair(i.label) || !isRange(i)) errs.push(`${id}: input ${i.key} needs a label {en, fa} and min < max, a step that fits, start in range`);
      else if (i.unit !== undefined && !(isPair(i.unit) && i.unit.en.includes('{n}') && i.unit.fa.includes('{n}'))) errs.push(`${id}: input ${i.key} unit must be {en, fa}, each with {n}`);
    }
    if (!uniqueIds(inputs.map((i) => ({ id: i && i.key })))) errs.push(`${id}: each input once`);
    if (!Array.isArray(k.options) || k.options.length < 3 || !k.options.every(isPair)) errs.push(`${id}: tweak needs 3+ options, each {en, fa}`);
    else if (!Number.isInteger(k.answer) || k.answer < 0 || k.answer >= k.options.length) errs.push(`${id}: answer must be an option index`);
  } else if (k.type === 'build') {
    if (k.model !== 'paycheck') errs.push(`${id}: build runs the paycheck model`);
    const step = k.step === undefined ? 100 : k.step;
    if (![k.income, k.floor, k.years].every(num) || !(k.income > 0) || !(k.floor >= 0 && k.floor < k.income) || !(k.years > 0)) errs.push(`${id}: build needs income > floor >= 0 and years > 0`);
    else if (!(Number.isInteger(step) && step > 0 && k.income % step === 0 && k.floor % step === 0)) errs.push(`${id}: build step must divide income and floor`);
    if (k.rate !== undefined && !num(k.rate)) errs.push(`${id}: build rate must be a number`);
    // The content answers a Build with the floor spent and the rest where the goal counts, so the goal must be one that more money in raises.
    if (!k.goal || !BUILD_GOALS.includes(k.goal.key) || !num(k.goal.min) || !(k.goal.min > 0)) errs.push(`${id}: build goal needs a key of ${BUILD_GOALS.join(', ')} and a min above 0`);
    const st = k.start;
    if (!st || !Number.isInteger(st.cash) || !Number.isInteger(st.invest) || st.cash < 0 || st.invest < 0 || st.cash % step || st.invest % step || k.income - st.cash - st.invest < k.floor) errs.push(`${id}: build start must be { cash, invest } on the step, leaving the floor to spend`);
  } else {
    if (k.model !== 'compound') errs.push(`${id}: draw runs the compound model`);
    const xs = Array.isArray(k.xs) ? k.xs : [];
    if (xs.length < 3 || xs.length > 8 || !xs.every(num) || xs.some((x, n) => n && x <= xs[n - 1])) errs.push(`${id}: draw needs 3 to 8 xs, rising`);
    if (!num(k.max) || !(k.max > 0)) errs.push(`${id}: draw needs a max above 0`);
    if (!num(k.tolerance) || !(k.tolerance > 0 && k.tolerance < 1)) errs.push(`${id}: draw tolerance is a share of the last real value, above 0 and below 1`);
    if (k.x !== undefined && !m.in.includes(k.x)) errs.push(`${id}: draw x must be an input of ${k.model}`);
    if (k.y !== undefined && !m.out.includes(k.y)) errs.push(`${id}: draw y must be an output of ${k.model}`);
    if (k.guide !== undefined && !m.out.includes(k.guide)) errs.push(`${id}: draw guide must be an output of ${k.model}`);
  }
  return errs;
}
// A Station or Lesson holds at most one Build (issue #44).
export const buildsOk = (checks) => checks.filter((k) => k.type === 'build').length <= 1;
// Review and the Recap never ask a Tweak, a Build or a Draw: the Cards they stand on need a plain Check too. Returns the Card ids that have none.
export const bareModelCards = (checks) => [...new Set(checks.filter((k) => ['tweak', 'build', 'draw'].includes(k.type)).map((k) => k.source))].filter((c) => !checks.some((k) => k.source === c && ['tap', 'tf', 'order', 'sort'].includes(k.type)));
// The player's own values a book item may ask for (issue #49). Keep in step with MINE in the engine.
const OWN_KEYS = ['capital', 'expenses'];
// How the correct option of one tap Check compares in length with the wrong ones, in one language.
// Returns { spread: the options differ too much, rank: 'longest' | 'shortest' | 'between' (ties count as between) }.
export function lengthSignal(check, lang = 'en') {
  const len = check.options.map((o) => o[lang].trim().length);
  const max = Math.max(...len), min = Math.min(...len);
  const own = len[check.answer], others = len.filter((_, i) => i !== check.answer);
  const rank = own > Math.max(...others) ? 'longest' : own < Math.min(...others) ? 'shortest' : 'between';
  return { spread: max - min > LENGTH_SLACK && max > min * LENGTH_RATIO, rank };
}
// Rule for a set of tap Checks: no length rank may hold the correct option too often.
export function lengthBalance(checks, where, errs) {
  const taps = checks.filter(wellFormedTap);
  if (taps.length < RANK_MIN_SET) return errs;
  const cap = Math.ceil(taps.length * RANK_SHARE);
  for (const lang of LANGS) {
    for (const rank of ['longest', 'shortest', 'between']) {
      const n = taps.filter((k) => lengthSignal(k, lang).rank === rank).length;
      if (n > cap) errs.push(`${where}: in ${lang}, the correct option is ${rank === 'between' ? 'neither the longest nor the shortest' : `the ${rank}`} in ${n} of ${taps.length} tap checks, at most ${cap} allowed (aim for about a third each)`);
    }
  }
  return errs;
}
// Two wordings count as the same when they differ only in case, spacing or punctuation.
const bare = (text) => text.toLowerCase().replace(/[\s\p{P}\p{S}]/gu, '');
// Rules for the Checks of one Lesson or Station: option spread per Check, and a second wording for the Fare.
export function checkWording(checks, where, errs) {
  for (const k of checks.filter(wellFormedTap)) for (const lang of LANGS) {
    if (lengthSignal(k, lang).spread) errs.push(`${k.id}: ${lang} options differ too much in length (longest over ${LENGTH_RATIO}x the shortest and more than ${LENGTH_SLACK} characters apart)`);
  }
  for (const k of checks.filter((x) => !['guess', 'draw', 'build'].includes(x.type))) { // a Guess, a Draw or a Build is never asked in a Fare
    if (!isPair(k.fare)) errs.push(`${k.id}: needs a "fare" prompt {en, fa}: the same Check in other words`);
    else if (isPair(k.prompt) && LANGS.some((lang) => bare(k.fare[lang]) === bare(k.prompt[lang]))) errs.push(`${k.id}: the "fare" prompt must differ from the prompt in both languages, by more than case or punctuation`);
  }
  return errs;
}

// The stages a book can have: the keys of TOPICS in the engine of index.html (a test keeps them in step).
export const STAGES = [1, 2, 3, 5, 6, 7];

export function validateBook(b, errs) {
  if (!/^b\d\d$/.test(b.id || '')) errs.push('id must look like b01');
  if (!b.title) errs.push('title missing');
  for (const k of ['author', 'why', 'badge']) if (!isPair(b[k])) errs.push(`${k} must be {en, fa}`);
  if (!Number.isInteger(b.year)) errs.push('year must be an integer');
  if (!STAGES.includes(b.stage)) errs.push(`stage must be one of ${STAGES.join(', ')}`);
  if (typeof b.must !== 'boolean') errs.push('must must be boolean');
  if (!isPair(b.edition)) errs.push('edition must be {en, fa}: the edition the Lessons follow (spec 6)');
  if (!TIER_CIRCLES[b.tier]) errs.push('tier must be high, mid or low');
  const cx = COMPLEXITY[b.complexity];
  if (!cx) errs.push('complexity must be 1 to 5');
  const circles = b.circles || [];
  if (TIER_CIRCLES[b.tier] && circles.length !== TIER_CIRCLES[b.tier]) errs.push(`tier ${b.tier} needs ${TIER_CIRCLES[b.tier]} circles, got ${circles.length}`);
  const ids = new Set();
  const uniq = (id, where) => { if (ids.has(id)) errs.push(`${where}: duplicate id ${id}`); ids.add(id); };
  circles.forEach((c, ci) => {
    const cid = `${b.id}c${ci + 1}`;
    if (c.id !== cid) errs.push(`circle ${ci + 1}: id must be ${cid}`);
    uniq(c.id, 'circle');
    if (!isPair(c.title)) errs.push(`${cid}: title must be {en, fa}`);
    const lessons = c.lessons || [];
    if (lessons.length < 3 || lessons.length > 5) errs.push(`${cid}: 3 to 5 lessons, got ${lessons.length}`);
    if (cx && (lessons.length < cx.lessons[0] || lessons.length > cx.lessons[1])) errs.push(`${cid}: complexity ${b.complexity} needs ${cx.lessons.join(' to ')} lessons, got ${lessons.length}`);
    lessons.forEach((l, li) => {
      const lid = `${cid}l${li + 1}`;
      if (l.id !== lid) errs.push(`${cid} lesson ${li + 1}: id must be ${lid}`);
      uniq(l.id, 'lesson');
      if (!isPair(l.title)) errs.push(`${lid}: title must be {en, fa}`);
      const items = l.items || [];
      const cards = items.filter((i) => i.kind === 'card');
      const checks = items.filter((i) => i.kind === 'check');
      if (cards.length < 10 || cards.length > 15) errs.push(`${lid}: 10 to 15 points, got ${cards.length}`);
      if (cx && (cards.length < cx.points[0] || cards.length > cx.points[1])) errs.push(`${lid}: complexity ${b.complexity} needs ${cx.points.join(' to ')} points, got ${cards.length}`);
      if (!cards.length || cards[0].frame !== true) errs.push(`${lid}: the first point must carry "frame": true (why this matters)`);
      if (items[0] && items[0].kind !== 'card') errs.push(`${lid}: must start with a card`);
      const minChecks = Math.floor(cards.length / 3), maxChecks = Math.ceil(cards.length / 2);
      if (checks.length < minChecks || checks.length > maxChecks) errs.push(`${lid}: ${cards.length} points need ${minChecks} to ${maxChecks} checks (one every 2 to 3 points), got ${checks.length}`);
      // gap rule: never more than 3 cards in a row without a check, except the last stretch may be 3
      let run = 0;
      for (const it of items) { if (it.kind === 'card') { run++; if (run > 3) { errs.push(`${lid}: more than 3 points in a row without a check`); break; } } else run = 0; }
      if (!checks.some((k) => k.type === 'tap')) errs.push(`${lid}: needs at least one tap check`);
      if (!checks.some((k) => k.type === 'tf')) errs.push(`${lid}: needs at least one true/false check`);
      checkWording(checks, lid, errs);
      if (!buildsOk(checks)) errs.push(`${lid}: at most one build check`);
      for (const c of bareModelCards(checks)) errs.push(`${lid}: card ${c} has a tweak, build or draw check but no plain check for Review`);
      if (Number.isInteger(l.minutes) && Math.abs(l.minutes - cards.length) > 4) errs.push(`${lid}: minutes should be about one per point`);
      items.forEach((it, idx) => {
        if (!it.id || !it.id.startsWith(lid)) errs.push(`${it.id}: id must start with ${lid}`);
        uniq(it.id, lid);
        if (it.kind === 'card') {
          if (!isPair(it.text)) errs.push(`${it.id}: text must be {en, fa}`);
          if (it.mine !== undefined && !isPair(it.mine)) errs.push(`${it.id}: mine must be {en, fa}`);
          else {
            if (sentences(it.text.en) > 2) errs.push(`${it.id}: en text has ${sentences(it.text.en)} sentences, max 2`);
            if (it.text.en.length > 220) errs.push(`${it.id}: en text ${it.text.en.length} chars, max 220`);
          }
        } else if (it.kind === 'check') {
          if (!isPair(it.prompt)) errs.push(`${it.id}: prompt must be {en, fa}`);
          const srcIdx = items.findIndex((i) => i.id === it.source && i.kind === 'card');
          if (srcIdx < 0) errs.push(`${it.id}: source card ${it.source} not found in this lesson`);
          else if (srcIdx > idx) errs.push(`${it.id}: source card ${it.source} must come BEFORE the check`);
          const src = items[srcIdx];
          if (it.type === 'tap') {
            if (!Array.isArray(it.options) || it.options.length < 3) errs.push(`${it.id}: tap needs 3+ options`);
            else {
              it.options.forEach((o, i) => { if (!isPair(o)) errs.push(`${it.id}: option ${i} must be {en, fa}`); });
              if (!Number.isInteger(it.answer) || it.answer < 0 || it.answer >= it.options.length) errs.push(`${it.id}: answer must be an option index`);
              else if (src && isPair(it.options[it.answer]) && !appearsIn(it.options[it.answer].en, src.text.en)) errs.push(`${it.id}: correct option "${it.options[it.answer].en}" is not worded in source card ${it.source}`);
            }
          } else if (it.type === 'tf') {
            if (typeof it.answer !== 'boolean') errs.push(`${it.id}: tf answer must be boolean`);
          } else if (it.type === 'order') {
            if (!Array.isArray(it.options) || it.options.length < 3 || it.options.length > 5) errs.push(`${it.id}: order needs 3 to 5 options`);
            else {
              const n = it.options.length;
              if (!Array.isArray(it.answer) || new Set(it.answer).size !== n || it.answer.some((x) => !Number.isInteger(x) || x < 0 || x >= n)) errs.push(`${it.id}: order answer must be a permutation of 0..${n - 1}`);
              it.options.forEach((o, i) => { if (!isPair(o)) errs.push(`${it.id}: option ${i} must be {en, fa}`); else if (src && !appearsIn(o.en, src.text.en)) errs.push(`${it.id}: option "${o.en}" is not worded in source card ${it.source}`); });
            }
          } else if (['guess', 'sort', 'tweak', 'build', 'draw'].includes(it.type)) {
            errs.push(...checkShape(it));
            // A Tweak is a Tap-one with a Model: its right option is worded in its source Card, as a Tap-one's is.
            if (it.type === 'tweak' && src && Array.isArray(it.options) && isPair(it.options[it.answer]) && !appearsIn(it.options[it.answer].en, src.text.en)) errs.push(`${it.id}: correct option "${it.options[it.answer].en}" is not worded in source card ${it.source}`);
          }
          else errs.push(`${it.id}: type must be tap, tf, order, guess, sort, tweak, build or draw`);
          if (it.sure !== undefined) errs.push(...checkShape(it).filter((e) => e.includes('sure')));
        } else if (it.kind === 'widget' && it.widget === 'own') { // issue #49: asks the player for their own values
          if (!isPair(it.title)) errs.push(`${it.id}: title must be {en, fa}`);
          if (!Array.isArray(it.asks) || !it.asks.length || it.asks.some((k) => !OWN_KEYS.includes(k))) errs.push(`${it.id}: asks must list keys from ${OWN_KEYS.join(', ')}`);
        } else errs.push(`${lid} item ${idx}: kind must be card, check or the own-values widget`);
      });
    });
  });
  lengthBalance(circles.flatMap((c) => (c.lessons || []).flatMap((l) => (l.items || []).filter((i) => i.kind === 'check'))), b.id || 'book', errs);
  return errs;
}

if (process.argv[1] && /validate-book-v3\.mjs$/.test(process.argv[1])) {
  let failed = 0;
  for (const file of process.argv.slice(2)) {
    let b;
    try { b = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { console.log(`${file}: INVALID JSON: ${e.message}`); failed++; continue; }
    const errs = validateBook(b, []);
    const lessons = (b.circles || []).reduce((a, c) => a + (c.lessons || []).length, 0);
    const points = (b.circles || []).reduce((a, c) => a + (c.lessons || []).reduce((x, l) => x + (l.items || []).filter((i) => i.kind === 'card').length, 0), 0);
    if (errs.length) { failed++; console.log(`${file}: FAIL (${errs.length})\n  - ${errs.slice(0, 40).join('\n  - ')}${errs.length > 40 ? `\n  - ... ${errs.length - 40} more` : ''}`); }
    else console.log(`${file}: OK (${(b.circles || []).length} circles, ${lessons} lessons, ${points} points)`);
  }
  process.exit(failed ? 1 : 0);
}
