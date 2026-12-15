// Issue #44: three Checks that run a Model, one video on a small phone (360x640), with the game's sound.
//   12-model-checks.mp4   s1: Draw the line, set by a finger drag (touch events) and the arrow keys, then the real line draws over it;
//                         s1: Tweak the inputs, sliders moved with the arrow keys, the chart in Persian runs right to left, then the answer;
//                         s1: Build then run, the steppers split the income, Run shows the years pass, then a free run again
//   After the video: every screen of the three kinds is measured at 320 px wide, in English and Persian, for sideways overflow.
// node scripts/playtest/video-checks-heavy.mjs <outDir> <debugPort>
// Needs ffmpeg on the PATH. Serve the repo first: python -m http.server 8774. GAME_URL overrides the address.
// <outDir> is created fresh: use a folder outside the repo. It edits localStorage inside its own fresh profile only.
import path from 'node:path';
import { launch } from './cdp-lib.mjs';
import { recorder, AUDIO_FLAGS } from './video-lib.mjs';
const out = process.argv[2];
const b = await launch(out, { port: +(process.argv[3] || 9654), width: 400, height: 720, flags: AUDIO_FLAGS });
const U = (process.env.GAME_URL || 'http://localhost:8774/index.html') + '?video=';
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
  const caption = (text) => {
    let c = document.getElementById('vcap');
    if (!c) { c = document.createElement('div'); c.id = 'vcap'; c.style.cssText = 'position:fixed;z-index:99998;left:8px;right:8px;top:72px;padding:7px 10px;border-radius:10px;background:rgba(0,0,0,.9);color:#fff;font:600 12.5px/1.35 system-ui;text-align:center;border:1px solid #fff5;pointer-events:none'; document.body.appendChild(c); }
    c.textContent = text; c.style.display = text ? 'block' : 'none';
  };
  // A dot under the finger while it touches the screen, so the drag shows in the video.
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
  // Answer every Check right until the one named. The Sure mark is set to Sure; a Guess is locked where it starts.
  const playTo = async (id, stopAt, quick = false) => {
    const go = quick ? async (el) => { el.click(); await wait(120); } : tap;
    let guard = 260;
    while (!q('.scoreboard') && guard-- > 0) {
      const cont = act('CONTINUE'); const prompt = q('h2.prompt');
      if (cont) { await go(cont, 200); continue; }
      if (!prompt) throw new Error('stuck');
      const k = checkFor(id, norm(prompt.innerText)); if (!k) throw new Error('no check for ' + prompt.innerText.slice(0, 40));
      if (k.id === stopAt) return k;
      if (k.sure && act('SURE', true)) await go(act('SURE', true), 150);
      if (k.type === 'guess') await go(q('[data-guess-lock]'), 380);
      else await go(find('ANSWER', k.answer), 380);
    }
    return null;
  };
  const wide = () => { const w = document.documentElement.clientWidth; return qa('.station.run *').filter((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && (r.right > w + 1 || r.left < -1) && !el.closest('.combo, #vcap'); }).map((el) => el.className && el.className.baseVal !== undefined ? 'svg:' + el.tagName : el.tagName + '.' + el.className).slice(0, 5); };`;
const log = []; const facts = {};
const run = async (code) => { const r = await b.js(`${H}\ntry { ${code}; return 'ok'; } catch (e) { return 'FAILED: ' + e.message; }`); if (r !== 'ok') log.push(r + ' in: ' + code.slice(0, 70)); return r; };
const fact = async (name, code) => { facts[name] = await b.js(`${H}\n${code}`); };
const VK = { ArrowRight: 39, ArrowLeft: 37, ArrowUp: 38, ArrowDown: 40 };
const key = async (k, n, gap = 160) => { for (let i = 0; i < n; i++) { await b.send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code: k, windowsVirtualKeyCode: VK[k] }); await b.send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code: k, windowsVirtualKeyCode: VK[k] }); await b.sleep(gap); } };
// A finger drag across the Draw chart, through the given points (shares of the chart's width and height).
// Touch input goes through rec.hold: no screenshot may be in flight while a touch point is sent (see video-lib.mjs).
const touch = (params) => rec.hold(() => b.send('Input.dispatchTouchEvent', params));
const drag = async (path, mirror) => {
  const box = await b.js(`const r = q('svg[data-draw]').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height };`);
  const at = ([fx, fy]) => ({ x: box.x + box.w * (mirror ? 1 - fx : fx), y: box.y + box.h * fy });
  await touch({ type: 'touchStart', touchPoints: [at(path[0])] }); await b.sleep(120);
  for (let i = 1; i < path.length; i++) {
    const [a, c] = [path[i - 1], path[i]];
    for (let s = 1; s <= 6; s++) { await touch({ type: 'touchMove', touchPoints: [at([a[0] + ((c[0] - a[0]) * s) / 6, a[1] + ((c[1] - a[1]) * s) / 6])] }); await b.sleep(45); }
  }
  await touch({ type: 'touchEnd', touchPoints: [] }); await b.sleep(200);
};

const seed = `const d = JSON.parse(localStorage.getItem('fi-roadmap-v1')) || {};
  const today = Math.floor(Date.UTC(new Date().getFullYear(), new Date().getMonth(), new Date().getDate()) / 86400000);
  d.onboard = { done: true, level: null, likes: [] }; d.farePassed = { s3: true, s4: true, s5: true }; d.lit = { s3: true, s4: true, s5: true }; d.xp = 150;
  d.hearts = { n: 5, at: null, day: today }; d.coins = 40; d.earned = 40; localStorage.setItem('fi-roadmap-v1', JSON.stringify(d)); return 1;`;
await b.go(U + 1); await b.js(`localStorage.clear(); return 1;`); await b.go(U + Date.now()); await b.sleep(700);
// Onboarding answered, three other Lessons passed (so Hearts are on in a new Lesson), five Hearts.
await b.js(seed);
await rec.go(U + Date.now()); await b.sleep(900);
rec.start();
await fact('start', `return { hearts: save().hearts.n, onboarding: !!q('.onboard'), hscroll: hscroll() };`);
// ---- Draw the line
await run(`finger(); caption('Lesson 1 ends with three new Checks. Each one runs a small money Model.'); await wait(2400); await tap(act('OPEN_STATION', 's1'), 800); await playTo('s1', 's1k8', true)`);
await fact('drawShown', `return { points: qa('[data-draw-pt]').length, role: q('svg[data-draw]').getAttribute('role'), lock: q('[data-draw-lock]').disabled, hscroll: hscroll() };`);
await run(`caption('Draw the line: drag a finger to set how much there is every 5 years.'); q('svg[data-draw]').scrollIntoView({ block: 'center' }); await wait(2600)`);
await drag([[0.2, 0.9], [0.32, 0.82], [0.5, 0.72], [0.7, 0.58], [0.88, 0.45], [0.99, 0.36]], false);
await fact('afterDrag', `return { set: qa('[data-draw-pt]').map((x) => x.getAttribute('aria-valuenow')), lock: q('[data-draw-lock]').disabled };`);
await run(`caption('The arrow keys move a point too.'); await wait(600); qa('[data-draw-pt]').pop().focus(); await wait(800)`);
await key('ArrowUp', 6, 220);
await fact('afterKeys', `return { last: qa('[data-draw-pt]').pop().getAttribute('aria-valuenow'), focused: document.activeElement && document.activeElement.getAttribute('data-draw-pt'), lockAction: q('[data-draw-lock]').getAttribute('data-action') };`);
await fact('coinsBeforeDraw', `return save().coins;`);
await run(`await wait(600); caption('Lock it: the real line draws over yours.'); await tap(q('[data-draw-lock]'), 1200); q('svg.drawsvg').scrollIntoView({ block: 'center' }); await wait(3800)`);
await fact('drawLocked', `const d = save(); return { feedback: q('.feedback') ? norm(q('.feedback').innerText) : null, real: !!q('svg.drawsvg .real'), cells: qa('.guesscell b').map((x) => x.innerText), explain: !!q('.explain'), hearts: d.hearts.n, coins: d.coins, hscroll: hscroll() };`);
await run(`caption('Close enough at year 30: that counts as right. Far off would cost nothing and bring the Card back tomorrow.'); q('.explain').scrollIntoView({ block: 'center' }); await wait(4200); caption('')`);
// ---- Tweak the inputs
await run(`await tap(act('CONTINUE'), 300); await playTo('s1', 's1k9')`);
await fact('tweakShown', `return { sliders: qa('[data-tweak]').map((x) => x.getAttribute('data-tweak') + '=' + x.value), end: q('.mbig b').innerText, chart: !!q('.model svg.chart'), hscroll: hscroll() };`);
await run(`caption('Tweak the inputs: a live Model, then one question it answers.'); scrollTo(0, 0); await wait(3000); q('[data-tweak="years"]').scrollIntoView({ block: 'center' }); await wait(500); caption('Years from 20 to 40, with the arrow keys.'); q('[data-tweak="years"]').focus(); await wait(900)`);
await key('ArrowRight', 4, 380);
await fact('years40', `return { years: q('[data-tweak="years"]').value, end: q('.mbig b').innerText, valuetext: q('[data-tweak="years"]').getAttribute('aria-valuetext') };`);
await run(`q('.model').scrollIntoView({ block: 'start' }); await wait(2600); caption('Now 200 a month for 20 years.'); q('[data-tweak="years"]').scrollIntoView({ block: 'center' }); q('[data-tweak="years"]').focus(); await wait(500)`);
await key('ArrowLeft', 4, 200);
await run(`q('[data-tweak="monthly"]').focus(); await wait(300)`);
await key('ArrowRight', 2, 380);
await fact('amount200', `return { monthly: q('[data-tweak="monthly"]').value, years: q('[data-tweak="years"]').value, end: q('.mbig b').innerText };`);
await run(`q('.model').scrollIntoView({ block: 'start' }); await wait(2600); caption('In Persian the chart runs right to left. The numbers still read left to right.'); await tap(find('SET_MODE', 'FA'), 300); q('.model').scrollIntoView({ block: 'start' }); await wait(3400)`);
await fact('tweakFa', `const xs = qa('.model svg.chart .al').filter((x) => x.getAttribute('text-anchor') === 'middle'); return { dir: document.documentElement.dir, firstTick: xs[0] && xs[0].textContent, firstX: xs[0] && +xs[0].getAttribute('x'), lastX: xs.length && +xs[xs.length - 1].getAttribute('x'), svgDir: q('.model svg.chart').getAttribute('direction'), hscroll: hscroll() };`);
await run(`await tap(find('SET_MODE', 'EN'), 300); caption('Twice the time gives more than twice the amount.'); await tap(find('ANSWER', 1), 1400)`);
await fact('tweakRight', `return { feedback: q('.feedback') ? norm(q('.feedback').innerText) : null, explain: q('.explain') && q('.explain').innerText, hearts: save().hearts.n };`);
await run(`q('.explain').scrollIntoView({ block: 'center' }); await wait(3000); caption('')`);
// ---- Build then run
await run(`await tap(act('CONTINUE'), 300); await playTo('s1', 's1k10')`);
await fact('buildShown', `return { spend: q('.brow .bval').innerText, run: q('[data-build-run]').innerText, hscroll: hscroll(), wide: wide() };`);
await run(`caption('Build it, then run it: split 2,000 a month. At least 1,000 must stay for living.'); scrollTo(0, 0); await wait(3200);
  caption('Cash grows at 0 percent. Move it to Invest.'); for (let i = 0; i < 3; i++) await tap(act('UI_BUILD_STEP', { key: 'cash', d: -1 }), 260); for (let i = 0; i < 3; i++) await tap(act('UI_BUILD_STEP', { key: 'invest', d: 1 }), 260); await wait(900)`);
await fact('split', `return { run: q('[data-build-run]').getAttribute('data-action'), spend: q('.brow .bval').innerText, focus: document.activeElement && document.activeElement.getAttribute('aria-label') };`);
await fact('coinsBeforeBuild', `return save().coins;`);
await run(`caption('Run: ten years pass.'); await tap(q('[data-build-run]'), 600); q('.bresult').scrollIntoView({ block: 'center' }); await wait(3400)`);
await fact('built', `const d = save(); return { feedback: q('.feedback') ? norm(q('.feedback').innerText) : null, year: q('[data-build-year]').innerText, cells: qa('[data-build-out]').map((x) => x.innerText), goal: q('.bgoal').innerText, coins: d.coins, hearts: d.hearts.n, hscroll: hscroll() };`);
await run(`caption('Goal met on the first run: that one is graded. Run again as often as you like, for free.'); await wait(3000);
  for (let i = 0; i < 6; i++) await tap(act('UI_BUILD_STEP', { key: 'invest', d: 1 }), 200); await tap(q('[data-build-run]'), 600); q('.bresult').scrollIntoView({ block: 'center' }); await wait(3400)`);
await fact('runAgain', `const d = save(); return { cells: qa('[data-build-out]').map((x) => x.innerText), runs: q('[data-build-result]').getAttribute('data-runs'), coins: d.coins, hearts: d.hearts.n, again: q('[data-build-run]').innerText };`);
await run(`caption('No Coins and no Heart for a run again. The first run counted.'); q('.feedback').scrollIntoView({ block: 'center' }); await wait(3200); caption('')`);
const file = path.join(out, '12-model-checks.mp4');
const made = await rec.finish(file);

// ---- 320 px: every screen of the three kinds, in English and Persian, measured for sideways overflow (not recorded)
await b.send('Emulation.setDeviceMetricsOverride', { width: 320, height: 640, deviceScaleFactor: 2, mobile: true });
const fit320 = {};
for (const mode of ['EN', 'FA']) {
  await b.go(U + 'fit' + mode); await b.js(`localStorage.clear(); return 1;`); await b.go(U + 'fit' + mode + Date.now()); await b.js(seed); await b.go(U + 'fit2' + mode + Date.now()); await b.sleep(700);
  fit320[mode] = await b.js(`${H}
    const res = {}; const m = async (name) => { scrollTo(0, 0); await wait(80); res[name] = { hscroll: hscroll(), wide: wide() }; };
    find('SET_MODE', '${mode}').click(); await wait(300); act('OPEN_STATION', 's1').click(); await wait(600);
    await playTo('s1', 's1k8', true); await m('draw');
    for (let i = 1; i < 7; i++) { q('[data-draw-pt="' + i + '"]').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true })); await wait(20); }
    q('[data-draw-lock]').click(); await wait(400); await m('drawLocked');
    await playTo('s1', 's1k9', true); await m('tweak'); find('ANSWER', 0).click(); await wait(300); await m('tweakHint'); find('ANSWER', 1).click(); await wait(300); await m('tweakRight');
    await playTo('s1', 's1k10', true); await m('build'); q('[data-build-run]').click(); await wait(400); await m('buildMissed');
    return res;`);
}
console.log(JSON.stringify({ file, ...made, failedSteps: log, pageErrors: b.errors, facts, fit320 }, null, 1));
b.close();
