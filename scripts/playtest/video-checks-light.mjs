// Issue #43: three new kinds of Check, one video on a small phone (360x640), with the game's sound.
//   11-check-kinds.mp4   s1: the Sure mark locks the answers until it is set, then pays 2 more Coins when sure and right;
//                        s1: Guess first, moved with the arrow keys, far off: no Heart lost, the Card due tomorrow;
//                        the Lesson end shows "Sure N times, right M";
//                        s2: Sort into buckets, one wrong drop then the rest: one wrong answer, one Heart, the why of each drop
// node scripts/playtest/video-checks-light.mjs <outDir> <debugPort>
// Needs ffmpeg on the PATH. Serve the repo first: python -m http.server 8773. GAME_URL overrides the address.
// <outDir> is created fresh: use a folder outside the repo. It edits localStorage inside its own fresh profile only.
import path from 'node:path';
import { launch } from './cdp-lib.mjs';
import { recorder, AUDIO_FLAGS } from './video-lib.mjs';
const out = process.argv[2];
const b = await launch(out, { port: +(process.argv[3] || 9653), width: 400, height: 720, flags: AUDIO_FLAGS });
const U = (process.env.GAME_URL || 'http://localhost:8773/index.html') + '?video=';
await b.send('Emulation.setDeviceMetricsOverride', { width: 360, height: 640, deviceScaleFactor: 2, mobile: true });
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
  const norm = (x) => x.replace(/\\s+/g, ' ').trim();
  const act = (type, value) => qa('[data-action]').find((x) => { const a = JSON.parse(x.getAttribute('data-action')); return a.type === type && (value === undefined || JSON.stringify(a.value) === JSON.stringify(value)) && x.getBoundingClientRect().width > 0 && !x.disabled; });
  const checkFor = (id, text) => FI.content.station(id).items.find((i) => i.kind === 'check' && [i.prompt.en, i.fare && i.fare.en].filter(Boolean).some((p) => norm(p) === text));
  const save = () => JSON.parse(localStorage.getItem('fi-roadmap-v1'));
  // Answer every Check right until the one named (or the scoreboard). A Sort is placed item by item; the Sure mark is set to Sure.
  const playTo = async (id, stopAt) => {
    let guard = 260;
    while (!q('.scoreboard') && guard-- > 0) {
      const cont = act('CONTINUE'); const prompt = q('h2.prompt');
      if (cont) { await tap(cont, 200); continue; }
      if (!prompt) throw new Error('stuck');
      const k = checkFor(id, norm(prompt.innerText)); if (!k) throw new Error('no check for ' + prompt.innerText.slice(0, 40));
      if (k.id === stopAt) return k;
      if (k.sure && act('SURE', true)) await tap(act('SURE', true), 150);
      if (k.type === 'order') { for (const i of k.answer) await tap(find('UI_ORDER_ADD', i), 100); await tap(qa('.station.run .actions .btn.primary')[0], 380); }
      else if (k.type === 'sort') { for (const it of k.items) { await tap(act('UI_SORT_PICK', it.id), 80); await tap(act('SORT_DROP', { item: it.id, bucket: it.bucket }), 120); } await wait(300); }
      else if (k.type === 'guess') { await tap(q('[data-guess-lock]'), 380); }
      else await tap(find('ANSWER', k.answer), 380);
    }
    return null;
  };`;
const log = []; const facts = {};
const run = async (code) => { const r = await b.js(`${H}\ntry { ${code}; return 'ok'; } catch (e) { return 'FAILED: ' + e.message; }`); if (r !== 'ok') log.push(r + ' in: ' + code.slice(0, 70)); return r; };
const fact = async (name, code) => { facts[name] = await b.js(`${H}\n${code}`); };
const key = async (k, n) => { for (let i = 0; i < n; i++) { await b.send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code: k, windowsVirtualKeyCode: k === 'ArrowRight' ? 39 : 37 }); await b.send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code: k, windowsVirtualKeyCode: k === 'ArrowRight' ? 39 : 37 }); await b.sleep(110); } };

await b.go(U + 1); await b.js(`localStorage.clear(); return 1;`); await b.go(U + Date.now()); await b.sleep(700);
// Onboarding answered, three other Lessons passed (so hearts are on in a new Lesson), five Hearts.
await b.js(`const d = JSON.parse(localStorage.getItem('fi-roadmap-v1')) || {};
  const today = Math.floor(Date.UTC(new Date().getFullYear(), new Date().getMonth(), new Date().getDate()) / 86400000);
  d.onboard = { done: true, level: null, likes: [] }; d.farePassed = { s3: true, s4: true, s5: true }; d.lit = { s3: true, s4: true, s5: true }; d.xp = 150;
  d.hearts = { n: 5, at: null, day: today }; d.coins = 40; d.earned = 40; localStorage.setItem('fi-roadmap-v1', JSON.stringify(d)); return 1;`);
await rec.go(U + Date.now()); await b.sleep(900);
rec.start();
await fact('start', `return { hearts: save().hearts.n, onboarding: !!q('.onboard'), hscroll: document.documentElement.scrollWidth > document.documentElement.clientWidth };`);
// ---- the Sure mark
await run(`caption('Lesson 1. Three new kinds of Check are in it and in Lesson 2.'); await wait(2200); await tap(act('OPEN_STATION', 's1'), 800); await playTo('s1', 's1k3')`);
await fact('sureLocked', `return { asks: !!q('.surerow'), answersOff: qa('.station.run .tf .btn').every((x) => x.disabled), hscroll: document.documentElement.scrollWidth > document.documentElement.clientWidth };`);
await run(`caption('Say how sure: the answers stay locked until you mark Sure or Not sure.'); q('.surerow').scrollIntoView({ block: 'center' }); await wait(3400)`);
await fact('coinsBeforeSure', `return save().coins;`);
await run(`caption('Sure, and the answer is right: 2 more Coins.'); await tap(act('SURE', true), 700); await tap(find('ANSWER', false), 2600)`);
await fact('sureRight', `return { feedback: q('.feedback') ? norm(q('.feedback').innerText) : null, coins: save().coins };`);
// ---- Guess first
await run(`await tap(act('CONTINUE'), 300); await playTo('s1', 's1k7')`);
await fact('guessShown', `const r = q('[data-guess]'); return { slider: !!r, label: r && r.getAttribute('aria-label'), lock: !!q('[data-guess-lock]'), hscroll: document.documentElement.scrollWidth > document.documentElement.clientWidth };`);
await run(`caption('Guess first: set the slider, then lock it. The arrow keys move it too.'); q('[data-guess]').scrollIntoView({ block: 'center' }); q('[data-guess]').focus(); await wait(2200)`);
await key('ArrowRight', 4);
await fact('afterKeys', `return { value: +q('[data-guess]').value, shown: q('[data-guess-out]').textContent, lock: q('[data-guess-lock]').getAttribute('data-action') };`);
await run(`await wait(900); caption('Far off: the real number counts up beside the guess, then why.'); await tap(q('[data-guess-lock]'), 4200)`);
await fact('guessFar', `const d = save(); const today = Math.floor(Date.UTC(new Date().getFullYear(), new Date().getMonth(), new Date().getDate()) / 86400000);
  return { feedback: q('.feedback') ? norm(q('.feedback').innerText) : null, real: q('[data-countup]') && q('[data-countup]').textContent, explain: !!q('.explain'), hearts: d.hearts.n, dueInDays: d.deck.s1c5 ? d.deck.s1c5.due - today : null };`);
await run(`caption('Not wrong either: no Heart lost, and the Card comes back in Review tomorrow.'); q('.feedback').scrollIntoView({ block: 'center' }); await wait(3200)`);
// ---- the Lesson end
await run(`caption(''); await playTo('s1', null)`);
await fact('end', `return { sureLine: q('.sureline') ? q('.sureline').innerText : null, praise: q('.praise') ? q('.praise').innerText : null };`);
await run(`caption('The Lesson end counts the Sure marks.'); q('.sureline').scrollIntoView({ block: 'center' }); await wait(3600); await tap(act('CONTINUE'), 600); if (act('TAKE_PICK', 'coins')) await tap(act('TAKE_PICK', 'coins'), 1600); for (let i = 0; i < 4 && act('CONTINUE'); i++) await tap(act('CONTINUE'), 600); await tap(act('BACK_TO_PATH'), 900)`);
// ---- Sort into buckets
await run(`caption('Lesson 2 holds a Sort.'); await wait(1200); await tap(act('OPEN_STATION', 's2'), 800); await playTo('s2', 's2k10')`);
await fact('sortShown', `return { items: qa('.sortitems .btn').length, buckets: qa('.bucket').length, hscroll: document.documentElement.scrollWidth > document.documentElement.clientWidth };`);
await run(`caption('Sort into buckets: tap an item, then the bucket it belongs in.'); q('.sortitems').scrollIntoView({ block: 'center' }); await wait(2600);
  const k = FI.content.item('s2', 's2k10'); const it = k.items[0]; const wrong = k.buckets.find((x) => x.id !== it.bucket).id;
  await tap(act('UI_SORT_PICK', it.id), 700); caption('A wrong bucket: a miss, and the item stays.'); await tap(act('SORT_DROP', { item: it.id, bucket: wrong }), 2600)`);
await fact('sortMiss', `return { note: q('.sortnote') && norm(q('.sortnote').innerText), hearts: save().hearts.n };`);
await run(`const k = FI.content.item('s2', 's2k10'); caption('A right drop shows why.');
  for (const [n, it] of k.items.entries()) { if (!act('UI_SORT_PICK', it.id) && !q('.sortitem.sel')) continue; if (!q('.sortitem.sel')) await tap(act('UI_SORT_PICK', it.id), 250); await tap(act('SORT_DROP', { item: it.id, bucket: it.bucket }), n === 0 ? 2600 : 900); if (n === 0) caption(''); }
  await wait(600)`);
await fact('sortDone', `return { feedback: q('.feedback') ? norm(q('.feedback').innerText) : null, hearts: save().hearts.n, missed: !!(save().deck.s2c5 && save().deck.s2c5.missed) };`);
await run(`caption('Every item placed: one miss makes it one wrong answer, one Heart at most.'); q('.feedback').scrollIntoView({ block: 'center' }); await wait(3600); caption('')`);
const file = path.join(out, '11-check-kinds.mp4');
const made = await rec.finish(file);
console.log(JSON.stringify({ file, ...made, failedSteps: log, pageErrors: b.errors, facts }, null, 1));
b.close();
