// Issue #46: the first Section has Checks of all six new kinds. One video on a small phone (360x640), with the game's sound.
//   13-first-section.mp4   s2: the Sure mark, then Tweak the inputs on fees; s3: Sure, Sort (learn it or leave it), Guess (the Brazil study);
//                          s4: Sort the habits by how often; s5: Build then run (the 70/15/15 split), Draw the line by a finger drag;
//                          s6 in Persian: the Sure mark and a Guess. Every Station is played to its end screen.
//   After the video (not recorded): s1 to s6 played to the end in English and in Persian, every Check answered right,
//   each step measured for sideways scroll.
// node scripts/playtest/video-content-s1.mjs <outDir> <debugPort>
// Needs ffmpeg on the PATH. Serve the repo first: python -m http.server 8776. GAME_URL overrides the address.
// <outDir> is created fresh: use a folder outside the repo. It edits localStorage inside its own fresh profile only.
import path from 'node:path';
import { launch } from './cdp-lib.mjs';
import { recorder, AUDIO_FLAGS } from './video-lib.mjs';
const out = process.argv[2];
const b = await launch(out, { port: +(process.argv[3] || 9656), width: 400, height: 720, flags: AUDIO_FLAGS });
const U = (process.env.GAME_URL || 'http://localhost:8776/index.html') + '?video=';
await b.send('Emulation.setDeviceMetricsOverride', { width: 360, height: 640, deviceScaleFactor: 2, mobile: true });
await b.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
const rec = await recorder(b, out);
const H = `
  const tap = async (el, hold = 420) => {
    if (!el) throw new Error('nothing to tap');
    if (getComputedStyle(el.closest('.actions, .feedback, .overlay') || el).position !== 'fixed') { el.scrollIntoView({ block: 'center' }); await wait(160); }
    const r = el.getBoundingClientRect(); const d = document.createElement('div');
    d.style.cssText = 'position:fixed;z-index:99999;width:44px;height:44px;border-radius:50%;background:rgba(255,255,255,.55);border:2px solid #fff;pointer-events:none;left:' + (r.left + r.width / 2 - 22) + 'px;top:' + (r.top + r.height / 2 - 22) + 'px';
    document.body.appendChild(d); await wait(200); el.click(); await wait(120); d.remove(); await wait(hold);
  };
  const quick = async (el, hold = 120) => { if (!el) throw new Error('nothing to tap'); el.click(); await wait(hold); };
  const caption = (text) => {
    let c = document.getElementById('vcap');
    if (!c) { c = document.createElement('div'); c.id = 'vcap'; c.style.cssText = 'position:fixed;z-index:99998;left:8px;right:8px;top:72px;padding:7px 10px;border-radius:10px;background:rgba(0,0,0,.9);color:#fff;font:600 12.5px/1.35 system-ui;text-align:center;border:1px solid #fff5;pointer-events:none'; document.body.appendChild(c); }
    c.textContent = text; c.style.display = text ? 'block' : 'none';
  };
  const finger = () => {
    if (window.__finger) return; window.__finger = true;
    const d = document.createElement('div'); d.style.cssText = 'position:fixed;z-index:99999;width:40px;height:40px;margin:-20px 0 0 -20px;border-radius:50%;background:rgba(255,255,255,.5);border:2px solid #fff;pointer-events:none;display:none';
    document.body.appendChild(d);
    const at = (e) => { d.style.left = e.clientX + 'px'; d.style.top = e.clientY + 'px'; };
    addEventListener('pointerdown', (e) => { at(e); d.style.display = 'block'; }, true);
    addEventListener('pointermove', at, true);
    addEventListener('pointerup', () => { d.style.display = 'none'; }, true);
  };
  const norm = (x) => x.replace(/\\s+/g, ' ').trim();
  const act = (type, value) => qa('[data-action]').find((x) => { const a = JSON.parse(x.getAttribute('data-action')); return a.type === type && (value === undefined || JSON.stringify(a.value) === JSON.stringify(value)) && x.getBoundingClientRect().width > 0 && !x.disabled; });
  const checkFor = (id, text) => FI.content.station(id).items.find((i) => i.kind === 'check' && [i.prompt.en, i.prompt.fa, i.fare && i.fare.en, i.fare && i.fare.fa].filter(Boolean).some((p) => norm(p) === text));
  const save = () => JSON.parse(localStorage.getItem('fi-roadmap-v1'));
  const hscroll = () => document.documentElement.scrollWidth > document.documentElement.clientWidth;
  const wide = () => { const w = document.documentElement.clientWidth; return qa('.station.run *').filter((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && (r.right > w + 1 || r.left < -1) && !el.closest('.combo, #vcap'); }).map((el) => el.className && el.className.baseVal !== undefined ? 'svg:' + el.tagName : el.tagName + '.' + el.className).slice(0, 5); };
  const setRange = (el, v) => { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); };
  // Answer one Check right, with no show. A Guess is set to its answer; a Draw is set to its real line by the arrow keys;
  // a Build moves all it can to where the goal counts.
  const solve = async (k, go = quick) => {
    if (k.sure && act('SURE', true)) await go(act('SURE', true), 120);
    if (k.type === 'guess') { setRange(q('[data-guess]'), k.answer); await go(q('[data-guess-lock]'), 300); }
    else if (k.type === 'sort') { for (const it of k.items) { await go(act('UI_SORT_PICK', it.id), 60); await go(act('SORT_DROP', { item: it.id, bucket: it.bucket }), 80); } }
    else if (k.type === 'order') { for (const i of k.answer) await go(act('UI_ORDER_ADD', i), 40); await go(qa('.station.run .actions .btn.primary')[0], 300); }
    else if (k.type === 'draw') {
      const st = k.max / 100 * 2;
      for (let i = 1; i < k.xs.length; i++) { const el = q('[data-draw-pt="' + i + '"]'); el.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true })); await wait(10);
        let now = +q('[data-draw-pt="' + i + '"]').getAttribute('aria-valuenow'); let n = 0;
        while (Math.abs(now - k.answer[i]) > st / 2 && n++ < 200) { q('[data-draw-pt="' + i + '"]').dispatchEvent(new KeyboardEvent('keydown', { key: now < k.answer[i] ? 'ArrowUp' : 'ArrowDown', bubbles: true })); await wait(5); now = +q('[data-draw-pt="' + i + '"]').getAttribute('aria-valuenow'); } }
      await go(q('[data-draw-lock]'), 300);
    }
    else if (k.type === 'build') {
      const other = k.goal.key === 'cash' ? 'invest' : 'cash'; const mine = other === 'cash' ? 'invest' : 'cash';
      for (let n = 0; n < 60 && act('UI_BUILD_STEP', { key: other, d: -1 }); n++) await go(act('UI_BUILD_STEP', { key: other, d: -1 }), 30);
      for (let n = 0; n < 60 && act('UI_BUILD_STEP', { key: mine, d: 1 }); n++) await go(act('UI_BUILD_STEP', { key: mine, d: 1 }), 30);
      await go(q('[data-build-run]'), 400);
    }
    else await go(find('ANSWER', k.answer), 300);
  };
  // Play on from where the Lesson is: every Check answered right until the one named (returned, not answered), or to the end screen.
  const playTo = async (id, stopAt, go = quick) => {
    let guard = 300;
    while (!q('.scoreboard') && guard-- > 0) {
      const cont = act('CONTINUE'); const prompt = q('h2.prompt');
      if (cont && !q('[data-build-run]')) { await go(cont, 160); continue; }
      if (!prompt) throw new Error('stuck');
      const k = checkFor(id, norm(prompt.innerText)); if (!k) throw new Error('no check for ' + prompt.innerText.slice(0, 40));
      if (k.id === stopAt) return k;
      if (q('.feedback .btn') && cont) { await go(cont, 160); continue; }
      await solve(k, go);
    }
    return null;
  };
  // From the end screen back to the Path: take Coins at the Pick, Continue through the rest.
  const toPath = async (go = quick) => {
    for (let n = 0; n < 30 && !q('.onward'); n++) { const c = find('TAKE_PICK', 'coins') || act('CONTINUE'); if (!c) { await wait(200); continue; } await go(c, 400); }
    const back = act('BACK_TO_PATH'); if (back) await go(back, 700);
    return !!q('.path, .sections');
  };`;
const log = []; const facts = {};
const run = async (code) => { const r = await b.js(`${H}\ntry { ${code}; return 'ok'; } catch (e) { return 'FAILED: ' + e.message; }`); if (r !== 'ok') log.push(r + ' in: ' + code.slice(0, 70)); return r; };
const fact = async (name, code) => { facts[name] = await b.js(`${H}\n${code}`); };
const VK = { ArrowRight: 39, ArrowLeft: 37, ArrowUp: 38, ArrowDown: 40 };
const key = async (k, n, gap = 160) => { for (let i = 0; i < n; i++) { await b.send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code: k, windowsVirtualKeyCode: VK[k] }); await b.send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code: k, windowsVirtualKeyCode: VK[k] }); await b.sleep(gap); } };
// A finger drag across the Draw chart through the real line of the Check. The chart is 320 by 196 units (CH in the render module).
// Touch input goes through rec.hold: no screenshot may be in flight while a touch point is sent (see video-lib.mjs).
const touch = (params) => rec.hold(() => b.send('Input.dispatchTouchEvent', params));
const dragLine = async (k) => {
  const box = await b.js(`const r = q('svg[data-draw]').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height };`);
  const x0 = k.xs[0]; const x1 = k.xs[k.xs.length - 1];
  const pts = k.xs.map((x, i) => [(44 + ((x - x0) / (x1 - x0)) * 266) / 320, (10 + (1 - k.answer[i] / k.max) * 162) / 196]).slice(1);
  const at = ([fx, fy]) => ({ x: box.x + box.w * fx, y: box.y + box.h * fy });
  await touch({ type: 'touchStart', touchPoints: [at(pts[0])] }); await b.sleep(120);
  for (let i = 1; i < pts.length; i++) {
    const [a, c] = [pts[i - 1], pts[i]];
    for (let s = 1; s <= 6; s++) { await touch({ type: 'touchMove', touchPoints: [at([a[0] + ((c[0] - a[0]) * s) / 6, a[1] + ((c[1] - a[1]) * s) / 6])] }); await b.sleep(45); }
  }
  await touch({ type: 'touchEnd', touchPoints: [] }); await b.sleep(200);
};

const seed = `const d = JSON.parse(localStorage.getItem('fi-roadmap-v1')) || {};
  const today = Math.floor(Date.UTC(new Date().getFullYear(), new Date().getMonth(), new Date().getDate()) / 86400000);
  d.onboard = { done: true, level: null, likes: [] }; d.farePassed = { s1: true }; d.lit = { s1: true }; d.xp = 50;
  d.hearts = { n: 5, at: null, day: today }; d.coins = 40; d.earned = 40; localStorage.setItem('fi-roadmap-v1', JSON.stringify(d)); return 1;`;
await b.go(U + 1); await b.js(`localStorage.clear(); return 1;`); await b.go(U + Date.now()); await b.sleep(700);
await b.js(seed);
await rec.go(U + Date.now()); await b.sleep(900);
rec.start();
await fact('start', `return { hearts: save().hearts.n, onboarding: !!q('.onboard, .onboardwall'), s2open: !!act('OPEN_STATION', 's2'), hscroll: hscroll() };`);
const feedback = `return { feedback: q('.feedback') ? norm(q('.feedback').innerText).slice(0, 160) : null, hearts: save().hearts.n, coins: save().coins, hscroll: hscroll(), wide: wide() };`;

// ---- s2: the Sure mark, then Tweak the inputs on fees
await run(`finger(); caption('Lesson 1 is done. Each of Lessons 2 to 6 now has Checks of the new kinds.'); await wait(2600); await tap(act('OPEN_STATION', 's2'), 800); await playTo('s2', 's2k8')`);
await run(`caption('The Sure mark: first say how sure you are. A right answer marked Sure pays extra.'); q('h2.prompt').scrollIntoView({ block: 'center' }); await wait(2600); await tap(act('SURE', true), 600); await tap(find('ANSWER', true), 1400)`);
await fact('s2k8', feedback);
await run(`caption(''); await tap(act('CONTINUE'), 300); await playTo('s2', 's2k11')`);
await fact('s2k11Shown', `return { sliders: qa('[data-tweak]').map((x) => x.getAttribute('data-tweak') + '=' + x.value), end: q('.mbig b') && q('.mbig b').innerText, hscroll: hscroll(), wide: wide() };`);
await run(`caption('Tweak the inputs: fees. Return after fees from 5 to 4 percent, with the arrow keys.'); scrollTo(0, 0); await wait(2600); q('[data-tweak="rate"]').scrollIntoView({ block: 'center' }); q('[data-tweak="rate"]').focus(); await wait(700)`);
await key('ArrowLeft', 2, 450);
await fact('fee4', `return { rate: q('[data-tweak="rate"]').value, end: q('.mbig b').innerText };`);
await run(`q('.model').scrollIntoView({ block: 'start' }); await wait(2600); caption('Back to 5 percent, and 20 less a month instead.'); q('[data-tweak="rate"]').scrollIntoView({ block: 'center' }); q('[data-tweak="rate"]').focus(); await wait(300)`);
await key('ArrowRight', 2, 200);
await run(`q('[data-tweak="monthly"]').focus(); await wait(300)`);
await key('ArrowLeft', 1, 450);
await fact('less20', `return { rate: q('[data-tweak="rate"]').value, monthly: q('[data-tweak="monthly"]').value, end: q('.mbig b').innerText };`);
await run(`q('.model').scrollIntoView({ block: 'start' }); await wait(2600); caption('The fee costs more: it comes off the growth every year.'); await tap(find('ANSWER', 0), 1400)`);
await fact('s2k11', feedback);
await run(`q('.explain').scrollIntoView({ block: 'center' }); await wait(3200); caption(''); await tap(act('CONTINUE'), 300); await playTo('s2'); caption('Lesson 2 passed.'); await wait(1800); caption(''); await toPath()`);
await fact('s2done', `return { passed: !!save().farePassed.s2, hearts: save().hearts.n };`);

// ---- s3: Sure, Sort, Guess
await run(`caption('Lesson 3: What not to learn.'); await tap(act('OPEN_STATION', 's3'), 800); caption(''); await playTo('s3', 's3k3')`);
await run(`caption('Sure, then answer.'); await tap(act('SURE', true), 500); await tap(find('ANSWER', true), 1300); caption(''); await tap(act('CONTINUE'), 300); await playTo('s3', 's3k5')`);
await run(`caption('Sort into buckets: tap one, then the bucket it belongs in.'); scrollTo(0, 0); await wait(2400);
  const k = FI.content.item('s3', 's3k5'); for (const it of k.items) { await tap(act('UI_SORT_PICK', it.id), 250); await tap(act('SORT_DROP', { item: it.id, bucket: it.bucket }), 450); }`);
await fact('s3k5', feedback);
await run(`await wait(1600); await tap(act('CONTINUE'), 300); await playTo('s3', 's3k6')`);
await run(`caption('Guess first: out of 100 persistent day traders, how many lost money?'); scrollTo(0, 0); await wait(2400); q('[data-guess]').focus(); await wait(300)`);
await key('ArrowRight', 47, 45);
await run(`await wait(700); await tap(q('[data-guess-lock]'), 1400)`);
await fact('s3k6', feedback);
await run(`caption('97 of 100. Close enough counts as right; far off costs no Heart.'); q('.feedback').scrollIntoView({ block: 'center' }); await wait(3000); caption(''); await tap(act('CONTINUE'), 300); await playTo('s3'); await wait(1200); await toPath()`);
await fact('s3done', `return { passed: !!save().farePassed.s3, hearts: save().hearts.n };`);

// ---- s4: Sort the habits
await run(`caption('Lesson 4: Getting better.'); await tap(act('OPEN_STATION', 's4'), 800); caption(''); await playTo('s4', 's4k3')`);
await run(`caption('Sort the habits by how often they come round.'); scrollTo(0, 0); await wait(2200);
  const k = FI.content.item('s4', 's4k3'); for (const it of k.items) { await tap(act('UI_SORT_PICK', it.id), 250); await tap(act('SORT_DROP', { item: it.id, bucket: it.bucket }), 450); }`);
await fact('s4k3', feedback);
await run(`await wait(1600); caption(''); await tap(act('CONTINUE'), 300); await playTo('s4'); await wait(1200); await toPath()`);
await fact('s4done', `return { passed: !!save().farePassed.s4, hearts: save().hearts.n };`);

// ---- s5: Build then run, Draw the line
await run(`caption('Lesson 5: Next 6 months.'); await tap(act('OPEN_STATION', 's5'), 800); caption(''); await playTo('s5', 's5k5')`);
await fact('s5k5Shown', `return { spend: q('.brow .bval') && q('.brow .bval').innerText, hscroll: hscroll(), wide: wide() };`);
await run(`caption('Build it, then run it: split the 500 left between cash and investing.'); scrollTo(0, 0); await wait(3000);
  for (let i = 0; i < 3; i++) await tap(act('UI_BUILD_STEP', { key: 'cash', d: -1 }), 260); for (let i = 0; i < 3; i++) await tap(act('UI_BUILD_STEP', { key: 'invest', d: 1 }), 260); await wait(700);
  caption('350 invested, 70 percent of the 500. Run: ten years pass.'); await wait(1600); await tap(q('[data-build-run]'), 600); q('.bresult').scrollIntoView({ block: 'center' }); await wait(3600)`);
await fact('s5k5', `const d = save(); return { feedback: q('.feedback') ? norm(q('.feedback').innerText).slice(0, 160) : null, cells: qa('[data-build-out]').map((x) => x.innerText), goal: q('.bgoal') && q('.bgoal').innerText, hearts: d.hearts.n, hscroll: hscroll() };`);
await run(`caption(''); await tap(act('CONTINUE'), 300); await playTo('s5', 's5k7')`);
await run(`caption('Draw the line: drag a finger to set how much there is every 2 years.'); q('svg[data-draw]').scrollIntoView({ block: 'center' }); await wait(2600)`);
const k5 = await b.js(`const k = FI.content.item('s5', 's5k7'); return { xs: k.xs, max: k.max, answer: k.answer };`);
await dragLine(k5);
await fact('drawSet', `return { set: qa('[data-draw-pt]').map((x) => x.getAttribute('aria-valuenow')), lock: q('[data-draw-lock]').disabled };`);
await run(`await wait(800); caption('Lock it: the real line draws over yours.'); await tap(q('[data-draw-lock]'), 1200); q('svg.drawsvg').scrollIntoView({ block: 'center' }); await wait(3800)`);
await fact('s5k7', feedback);
await run(`caption(''); q('.explain').scrollIntoView({ block: 'center' }); await wait(2400); await tap(act('CONTINUE'), 300); await playTo('s5'); await wait(1200); await toPath()`);
await fact('s5done', `return { passed: !!save().farePassed.s5, hearts: save().hearts.n };`);

// ---- s6 in Persian: Sure and a Guess
await run(`caption('Lesson 6 in Persian.'); await tap(find('SET_MODE', 'FA'), 500); await tap(act('OPEN_STATION', 's6'), 800); caption(''); await playTo('s6', 's6k3')`);
await fact('fa', `return { dir: document.documentElement.dir, lang: document.documentElement.lang, prompt: q('h2.prompt') && q('h2.prompt').innerText };`);
await run(`await wait(1600); await tap(act('SURE', true), 500); await tap(find('ANSWER', false), 1400)`);
await fact('s6k3', feedback);
await run(`await tap(act('CONTINUE'), 300); await playTo('s6', 's6k5'); scrollTo(0, 0); await wait(2400);
  const el = q('[data-guess]'); for (let v = +el.value; v > 5; v--) { setRange(el, v - 1); await wait(220); } await wait(700); await tap(q('[data-guess-lock]'), 1400)`);
await fact('s6k5', feedback);
await run(`q('.feedback').scrollIntoView({ block: 'center' }); await wait(2800); await tap(act('CONTINUE'), 300); await playTo('s6'); caption(''); await wait(2600); await toPath(tap)`);
await fact('s6done', `return { passed: !!save().farePassed.s6, hearts: save().hearts.n, hscroll: hscroll() };`);
const file = path.join(out, '13-first-section.mp4');
const made = await rec.finish(file);

// ---- Not recorded: s1 to s6 to the end in English and in Persian, from a fresh save, every step measured for sideways scroll.
const full = {};
for (const mode of ['EN', 'FA']) {
  await b.go(U + 'full' + mode); await b.js(`localStorage.clear(); return 1;`); await b.go(U + 'full' + mode + Date.now());
  await b.js(`const d = JSON.parse(localStorage.getItem('fi-roadmap-v1')) || {}; d.onboard = { done: true, level: null, likes: [] }; localStorage.setItem('fi-roadmap-v1', JSON.stringify(d)); return 1;`);
  await b.go(U + 'full2' + mode + Date.now()); await b.sleep(700);
  full[mode] = await b.js(`${H}
    const res = { dir: null, stations: {} }; find('SET_MODE', '${mode}').click(); await wait(300); res.dir = document.documentElement.dir;
    for (const id of ['s1', 's2', 's3', 's4', 's5', 's6']) {
      const r = { steps: 0, wide: [], asked: [] }; res.stations[id] = r;
      const open = act('OPEN_STATION', id); if (!open) { r.error = 'not open'; continue; } open.click(); await wait(500);
      let guard = 400;
      while (!q('.scoreboard') && guard-- > 0) {
        r.steps += 1; scrollTo(0, 0); await wait(20);
        if (hscroll()) r.wide.push('page'); const w = wide(); if (w.length) r.wide.push(...w);
        const prompt = q('h2.prompt'); const cont = act('CONTINUE');
        if (prompt && !q('.feedback .btn')) { const k = checkFor(id, norm(prompt.innerText)); if (!k) { r.error = 'no check for ' + prompt.innerText.slice(0, 40); break; } r.asked.push(k.id); await solve(k); continue; }
        if (cont) { await quick(cont, 140); continue; }
        r.error = 'stuck'; break;
      }
      r.passed = !!save().farePassed[id]; r.hearts = save().hearts.n; r.wide = [...new Set(r.wide)];
      const all = FI.content.station(id).items.filter((i) => i.kind === 'check').map((i) => i.id); r.notAsked = all.filter((x) => !r.asked.includes(x));
      r.asked = r.asked.length;
      await toPath();
    }
    return res;`);
}
console.log(JSON.stringify({ file, ...made, failedSteps: log, pageErrors: b.errors, facts, full }, null, 1));
b.close();
