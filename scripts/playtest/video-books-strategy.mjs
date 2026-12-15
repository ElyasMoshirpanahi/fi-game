// Issue #61: one end-to-end video on a small phone (360x640), with the game's sound.
//   books-strategy.mp4   Good to Great (b30) and Blue Ocean Strategy (b31) sit on the standard Path after the ten
//                        Reading Order books; the first Lesson of each book is played to its end in English and the
//                        second Lesson of each in Persian; the Library's Startup and Business filters list them
// node scripts/playtest/video-books-strategy.mjs <outDir> <debugPort>
// Needs ffmpeg on the PATH. Serve the repo first: python -m http.server 8782. GAME_URL overrides the address.
// <outDir> is created fresh: use a folder outside the repo. It edits localStorage inside its own fresh profile only.
import path from 'node:path';
import { launch } from './cdp-lib.mjs';
import { recorder, AUDIO_FLAGS } from './video-lib.mjs';
const out = process.argv[2];
const b = await launch(out, { port: +(process.argv[3] || 9662), width: 400, height: 720, flags: AUDIO_FLAGS });
const U = (process.env.GAME_URL || 'http://localhost:8782/index.html') + '?video=';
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
  const act = (type, value) => qa('[data-action]').find((x) => { const a = JSON.parse(x.getAttribute('data-action')); return a.type === type && (value === undefined || JSON.stringify(a.value) === JSON.stringify(value)) && x.getBoundingClientRect().width > 0 && !x.disabled; });
  const acts = (type) => qa('[data-action]').filter((x) => JSON.parse(x.getAttribute('data-action')).type === type && x.getBoundingClientRect().width > 0 && !x.disabled);
  const fits = () => document.documentElement.scrollWidth <= document.documentElement.clientWidth;
  const norm = (x) => String(x).replace(/\\s+/g, ' ').trim();
  // The Check on screen, found by its prompt in either language.
  const checkOnScreen = (lessonId) => {
    const p = q('h2.prompt'); if (!p) return null; const text = norm(p.innerText);
    const st = FI.content.station(lessonId);
    return st.items.find((i) => i.kind === 'check' && [i.prompt.en, i.prompt.fa, i.fare && i.fare.en, i.fare && i.fare.fa].filter(Boolean).some((x) => text.includes(norm(x))));
  };
  // Play the open Lesson to its end, answering right, until the Path is back.
  const playLesson = async (lessonId, slow) => {
    let guard = 300; let checks = 0;
    while (guard-- > 0) {
      if (q('.scoreboard') || q('.onward') || q('.chestpick, .chestwon') || act('OPEN_CHEST') || act('TAKE_PICK')) break;
      const k = checkOnScreen(lessonId); const cont = act('CONTINUE'); const knew = act('RATE', 'knew');
      if (k && !cont) {
        checks++;
        if (k.type === 'order') { for (const i of k.answer) await tap(act('UI_ORDER_ADD', i), 150); await tap(acts('ANSWER')[0], slow); }
        else await tap(act('ANSWER', k.answer), slow);
      } else if (q('h2.prompt') && !k && !cont) throw new Error('no Check found for: ' + norm(q('h2.prompt').innerText).slice(0, 80));
      else if (knew) await tap(knew, slow);
      else if (cont) await tap(cont, Math.round(slow * 0.7));
      else throw new Error('stuck in ' + lessonId);
    }
    if (guard <= 0) throw new Error('never ended ' + lessonId);
    return checks;
  };
  // From the scoreboard back to the Path: Continue, take a Pick (issue #42) or open a chest, Continue.
  const finish = async () => {
    let guard = 20;
    while (guard-- > 0 && !q('.onward')) {
      const pick = acts('TAKE_PICK')[0]; const open = act('OPEN_CHEST'); const cont = act('CONTINUE');
      if (pick) await tap(pick, 1600); else if (open) await tap(open, 1600); else if (cont) await tap(cont, 900); else break;
    }
  };
  const openLesson = async (lessonId) => {
    const circle = lessonId.slice(0, 5);
    const node = qa('[data-action]').find((x) => { const a = JSON.parse(x.getAttribute('data-action')); return JSON.stringify(a.value) === JSON.stringify(circle) && x.getBoundingClientRect().width > 0; });
    if (node) await tap(node, 900);
    const l = act('UI_PICK_LESSON', lessonId) || act('OPEN_STATION', lessonId); await tap(l, 900);
    const go = act('OPEN_STATION', lessonId); if (go) await tap(go, 900);
    let n = 40; while (!q('.card, h2.prompt') && n-- > 0) await wait(250);
    if (!q('.card, h2.prompt')) throw new Error('Lesson did not open: ' + lessonId);
  };`;
const log = []; const facts = {};
const run = async (code) => { const r = await b.js(`${H}\ntry { ${code}; return 'ok'; } catch (e) { return 'FAILED: ' + e.message; }`); if (r !== 'ok') log.push(r + ' in: ' + code.slice(0, 70)); return r; };
const fact = async (name, code) => { facts[name] = await b.js(`${H}\n${code}`); };
const leaf = (re) => `qa('*').find((x) => x.children.length === 0 && ${re}.test(x.textContent))`;

await b.go(U + 1); await b.js(`localStorage.clear(); return 1;`); await b.go(U + Date.now()); await b.sleep(700);
rec.start();
await run(`caption('A new player skips the questions. The standard Path follows.'); await wait(1800); await tap(act('ONBOARD_DONE'), 900)`);
await fact('path', `const ids = FI.content.sections.filter((x) => x.kind === 'book').map((x) => x.bookId); const last = Math.max(...FI.content.readingOrder.map((id) => ids.indexOf(id))); return { lastCurated: last, b30: ids.indexOf('b30'), b31: ids.indexOf('b31'), books: ids.length, fits: fits() };`);
await run(`caption('After the ten Reading Order books: Good to Great.'); const n = ${leaf('/Good to Great/')}; if (!n) throw new Error('b30 not on the Path'); n.scrollIntoView({ block: 'center' }); await wait(3000)`);
await run(`caption('Further on, with the Startup books: Blue Ocean Strategy.'); const n = ${leaf('/Blue Ocean Strategy/')}; if (!n) throw new Error('b31 not on the Path'); n.scrollIntoView({ block: 'center' }); await wait(3000)`);
await fact('onPath', `return { b30: !!${leaf('/Good to Great/')}, b31: !!${leaf('/Blue Ocean Strategy/')}, fits: fits() };`);
const play = async (lessonId, label, key) => {
  await run(`caption(${JSON.stringify(label)}); await openLesson('${lessonId}'); await wait(1500); caption(''); window.__n = await playLesson('${lessonId}', 650)`);
  await fact(key, `return { lesson: '${lessonId}', checks: window.__n, scoreboard: !!q('.scoreboard'), fits: fits(), dir: document.documentElement.dir, saved: !!JSON.parse(localStorage.getItem('fi-roadmap-v1')).farePassed['${lessonId}'] };`);
  await run(`caption('The Lesson is done.'); await wait(1600); caption(''); await finish(); await wait(900); if (q('.onward')) await tap(act('CONTINUE'), 900)`); // the Lesson end's Back leads to the Path
};
await play('b30c1l1', 'Good to Great, first Lesson, in English.', 'b30en');
await play('b31c1l1', 'Blue Ocean Strategy, first Lesson, in English.', 'b31en');
await run(`caption('Now in Persian.'); const fa = act('SET_MODE', 'FA'); if (fa) await tap(fa, 900); else { await tap(act('OPEN_PROFILE'), 700); await tap(act('SET_MODE', 'FA'), 700); await tap(act('BACK_TO_PATH'), 700); } await wait(900)`);
await fact('faMode', `return { mode: JSON.parse(localStorage.getItem('fi-roadmap-v1')).mode, dir: document.documentElement.dir, fits: fits() };`);
await play('b30c1l2', 'Good to Great, Lesson 2, in Persian.', 'b30fa');
await play('b31c1l2', 'Blue Ocean Strategy, Lesson 2, in Persian.', 'b31fa');
await run(`caption('The Library: the Startup filter lists Blue Ocean Strategy.'); if (!act('OPEN_TOOLS', 's6')) { const back = act('BACK_TO_PATH'); if (back) await tap(back, 700); } const en = act('SET_MODE', 'EN'); if (en) await tap(en, 600); const lib = act('OPEN_TOOLS', 's6'); if (!lib) throw new Error('no Library tools'); await tap(lib, 900); await tap(act('UI_STAGE', '5'), 900); const card = ${leaf('/Blue Ocean Strategy/')}; if (!card) throw new Error('not in the Library'); card.scrollIntoView({ block: 'center' }); await wait(2600)`);
await fact('library', `return { b31: !!${leaf('/Blue Ocean Strategy/')}, readingOrder: qa('.rorder li').length, fits: fits() };`);
await run(`caption('The Business filter lists Good to Great.'); await tap(act('UI_STAGE', '3'), 900); const card = ${leaf('/Good to Great/')}; if (!card) throw new Error('b30 not in the Library'); card.scrollIntoView({ block: 'center' }); await wait(2600); caption('')`);
const file = path.join(out, 'books-strategy.mp4');
const made = await rec.finish(file);
// The run also fails when what it shows is not so: a book before the curated ten, a Lesson not ended and saved, a sideways overflow.
const p = facts.path || {};
if (!(p.b30 > p.lastCurated && p.b31 > p.lastCurated)) log.push('a new book is not after the ten Reading Order books');
for (const k of ['b30en', 'b31en', 'b30fa', 'b31fa']) { const f = facts[k] || {}; if (!(f.checks > 0 && f.scoreboard && f.saved)) log.push(k + ' did not end and save'); if (k.endsWith('fa') !== (f.dir === 'rtl')) log.push(k + ' in the wrong language'); }
for (const [k, f] of Object.entries(facts)) if (f && f.fits === false) log.push(k + ' overflows sideways');
if (!(facts.library && facts.library.b31 && facts.library.readingOrder === 10)) log.push('Library check failed');
console.log(JSON.stringify({ file, ...made, failedSteps: log, pageErrors: b.errors, facts }, null, 1));
if (log.length || b.errors.length) process.exitCode = 1;
b.close();
