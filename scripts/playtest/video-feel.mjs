// Issue #45: one end-to-end video on a small phone (360x640), with the game's sound.
//   13-feel.mp4   a Lesson of ten answers and more, one wrong on purpose: each right answer in a row sounds one step
//                 of a major scale higher, the wrong one starts the climb again, and the answer button squashes once
//                 (not in the Fare, where the answer brings the next question at once)
// After the video, without recording: with reduced motion no button squashes, and with Sound off no oscillator is made.
// node scripts/playtest/video-feel.mjs <outDir> <debugPort>
// Needs ffmpeg on the PATH. Serve the repo first: python -m http.server 8766. GAME_URL overrides the address.
// <outDir> is created fresh: use a folder outside the repo. It edits localStorage inside its own fresh profile only.
import path from 'node:path';
import { launch } from './cdp-lib.mjs';
import { recorder, AUDIO_FLAGS } from './video-lib.mjs';
const out = process.argv[2];
const b = await launch(out, { port: +(process.argv[3] || 9603), width: 400, height: 720, flags: AUDIO_FLAGS });
const U = (process.env.GAME_URL || 'http://localhost:8766/index.html') + '?video=';
await b.send('Emulation.setDeviceMetricsOverride', { width: 360, height: 640, deviceScaleFactor: 2, mobile: true });
// Every note the game plays is kept, so the run can say what was heard.
await b.send('Page.addScriptToEvaluateOnNewDocument', { source: `window.__notes = []; window.__made = 0; window.__squashed = [];
  const make = BaseAudioContext.prototype.createOscillator;
  BaseAudioContext.prototype.createOscillator = function () { const o = make.call(this); window.__made++; const start = o.start.bind(o); o.start = (t) => { window.__notes.push(o.frequency.value); start(t); }; return o; };` });
const rec = await recorder(b, out);
const H = `
  const tap = async (el, hold = 420) => {
    if (!el) throw new Error('nothing to tap');
    if (getComputedStyle(el.closest('.actions, .feedback, .overlay') || el).position !== 'fixed') { el.scrollIntoView({ block: 'center' }); await wait(160); }
    const r = el.getBoundingClientRect(); const d = document.createElement('div');
    d.style.cssText = 'position:fixed;z-index:99999;width:44px;height:44px;border-radius:50%;background:rgba(255,255,255,.55);border:2px solid #fff;pointer-events:none;left:' + (r.left + r.width / 2 - 22) + 'px;top:' + (r.top + r.height / 2 - 22) + 'px';
    document.body.appendChild(d); await wait(200); el.click(); const sq = q('.squash'); if (sq) window.__squashed.push(sq.closest('.opts, .tf, .buckets, .actions, .feedback').className.split(' ')[0]); await wait(120); d.remove(); await wait(hold);
  };
  const caption = (text) => {
    let c = document.getElementById('vcap');
    if (!c) { c = document.createElement('div'); c.id = 'vcap'; c.style.cssText = 'position:fixed;z-index:99998;left:8px;right:8px;top:72px;padding:7px 10px;border-radius:10px;background:rgba(0,0,0,.9);color:#fff;font:600 12.5px/1.35 system-ui;text-align:center;border:1px solid #fff5;pointer-events:none'; document.body.appendChild(c); }
    c.textContent = text; c.style.display = text ? 'block' : 'none';
  };
  const norm = (x) => x.replace(/\\s+/g, ' ').trim();
  const act = (type, value) => qa('[data-action]').find((x) => { const a = JSON.parse(x.getAttribute('data-action')); return a.type === type && (value === undefined || JSON.stringify(a.value) === JSON.stringify(value)) && x.getBoundingClientRect().width > 0 && !x.disabled; });
  const save = () => JSON.parse(localStorage.getItem('fi-roadmap-v1'));
  const checkNow = () => { const p = q('h2.prompt'); if (!p) return null; const text = norm(p.innerText); return FI.content.station('s2').items.find((i) => i.kind === 'check' && [i.prompt.en, i.fare && i.fare.en].filter(Boolean).some((x) => norm(x) === text)); };
  // The climb so far, read from the notes: a right answer is three notes, the second a third above, the third an octave above.
  const heard = () => { const n = window.__notes; const steps = []; for (let i = 0; i + 2 < n.length; i++) if (Math.abs(n[i + 1] / n[i] - 1.2599) < 0.002 && Math.abs(n[i + 2] / n[i] - 2) < 0.002) steps.push(Math.round(12 * Math.log2(n[i] / 523.25))); return steps; };
  const right = async (k) => {
    if (k.type === 'order') { for (const i of k.answer) await tap(act('UI_ORDER_ADD', i), 120); await tap(qa('.station.run .actions .btn.primary')[0], 900); }
    else if (k.type === 'sort') { for (const it of k.items) { await tap(act('UI_SORT_PICK', it.id), 100); await tap(act('SORT_DROP', { item: it.id, bucket: it.bucket }), 250); } await wait(600); }
    else await tap(act('ANSWER', k.answer), 900);
  };`;
const log = []; const facts = {};
const run = async (code) => { const r = await b.js(`${H}\ntry { ${code}; return 'ok'; } catch (e) { return 'FAILED: ' + e.message; }`); if (r !== 'ok') log.push(r + ' in: ' + code.slice(0, 70)); return r; };
const fact = async (name, code) => { facts[name] = await b.js(`${H}\n${code}`); };

await b.go(U + 1); await b.js(`localStorage.clear(); return 1;`); await b.go(U + Date.now()); await b.sleep(700);
await run(`await tap(act('ONBOARD_DONE'), 500)`);
// The first Lesson is done, so the second is open.
await b.js(`const d = JSON.parse(localStorage.getItem('fi-roadmap-v1')); d.lit.s1 = true; d.farePassed.s1 = true; localStorage.setItem('fi-roadmap-v1', JSON.stringify(d)); return 1;`);
await rec.go(U + Date.now()); await b.sleep(700);
rec.start();
await run(`caption('Each right answer in a row sounds one step higher. The button squashes once.'); await wait(2600); await tap(act('OPEN_STATION', 's2'), 900)`);
// Ten answers and more: the seventh question is answered wrong once, on purpose.
await run(`let answers = 0; let asked = 0; let guard = 200; let missed = false; let fare = 0; let fareSquashes = 0;
  while (!q('.scoreboard') && guard-- > 0) {
    const cont = act('CONTINUE'); if (cont) { await tap(cont, 350); continue; }
    const k = checkNow(); if (!k) { const rate = act('RATE', 'knew'); if (rate) { await tap(rate, 300); continue; } throw new Error('stuck'); }
    asked++;
    if (act('SURE', true)) await tap(act('SURE', true), 500);
    if (!missed && asked >= 7 && (k.type === 'tap' || k.type === 'tf')) {
      missed = true; answers++; caption('A wrong answer on purpose: the climb starts again.'); await wait(1800);
      await tap(act('ANSWER', k.type === 'tf' ? !k.answer : (k.answer + 1) % k.options.length), 2000);
      if (act('CONTINUE')) continue;
    }
    const inFare = !!q('.fare, .panel .kicker') && /^Fare/i.test(q('.panel .kicker').innerText); const before = window.__squashed.length;
    await right(k); answers++; if (inFare) { fare++; fareSquashes += window.__squashed.length - before; } caption(answers < 3 ? 'Step ' + answers + ' of the scale.' : '');
  }
  if (!q('.scoreboard')) throw new Error('the Lesson did not end');
  window.__answers = answers; window.__fare = fare; window.__fareSquashes = fareSquashes`);
await fact('lesson', `return { answers: window.__answers, fare: window.__fare, fareSquashes: window.__fareSquashes, steps: heard(), squashed: window.__squashed, stillSquashing: qa('.squash').length, hscroll: document.documentElement.scrollWidth > document.documentElement.clientWidth };`);
await run(`caption(''); await wait(1800)`);
const file = path.join(out, '13-feel.mp4');
const made = await rec.finish(file);

// Not recorded: reduced motion, then Sound off.
const again = async (tweak) => { await b.js(`const d = JSON.parse(localStorage.getItem('fi-roadmap-v1')); ${tweak} d.run = null; localStorage.setItem('fi-roadmap-v1', JSON.stringify(d)); return 1;`); await b.go(U + Date.now()); await b.sleep(700); };
const oneAnswer = `await tap(act('OPEN_STATION', 's2'), 700); let guard = 20; while (!checkNow() && guard-- > 0) await tap(act('CONTINUE') || act('RATE', 'knew'), 300);
  if (act('SURE', true)) await tap(act('SURE', true), 300); window.__squashed = []; window.__made = 0; await right(checkNow())`;
await b.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
await again('');
await run(oneAnswer);
await fact('reducedMotion', `return { squashed: window.__squashed.length, notes: window.__made > 0 };`);
await b.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
await again('d.muted = true;');
await run(oneAnswer);
await fact('soundOff', `return { oscillators: window.__made, squashed: window.__squashed.length };`);

const climb = facts.lesson && facts.lesson.steps;
if (!climb || facts.lesson.answers < 10) log.push('fewer than ten answers');
else {
  const scale = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16]; const back = climb.indexOf(0, 1);
  if (back < 2 || climb.slice(0, back).some((x, i) => x !== scale[i]) || climb.slice(back).some((x, i) => x !== scale[i])) log.push('the climb is not a major scale that starts again: ' + climb);
  if (facts.lesson.squashed.length < facts.lesson.answers - facts.lesson.fare) log.push('an answer did not squash');
  if (!facts.lesson.fare || facts.lesson.fareSquashes) log.push('a Fare answer squashed, or no Fare was reached');
}
if (!facts.reducedMotion || facts.reducedMotion.squashed !== 0) log.push('squash under reduced motion');
if (!facts.soundOff || facts.soundOff.oscillators !== 0) log.push('oscillator with Sound off');
console.log(JSON.stringify({ file, ...made, failedSteps: log, pageErrors: b.errors, facts }, null, 1));
b.close();
