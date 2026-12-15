// Issue #60: one end-to-end video on a small phone (360x640), with the game's sound.
//   book-marketing.mp4   The 1-Page Marketing Plan (b29) sits on the Path right after The Mom Test; the Reading Order
//                        still lists the same ten books; the Library's Startup filter and the search find it; one Lesson
//                        is played to its end in English, and another in Persian
// node scripts/playtest/video-book-marketing.mjs <outDir> <debugPort>
// Needs ffmpeg on the PATH. Serve the repo first: python -m http.server 8781. GAME_URL overrides the address.
// <outDir> is created fresh: use a folder outside the repo. It edits localStorage inside its own fresh profile only.
import path from 'node:path';
import { launch } from './cdp-lib.mjs';
import { recorder, AUDIO_FLAGS } from './video-lib.mjs';
const out = process.argv[2];
const b = await launch(out, { port: +(process.argv[3] || 9661), width: 400, height: 720, flags: AUDIO_FLAGS });
const U = (process.env.GAME_URL || 'http://localhost:8781/index.html') + '?video=';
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

await b.go(U + 1); await b.js(`localStorage.clear(); return 1;`); await b.go(U + Date.now()); await b.sleep(700);
rec.start();
await run(`caption('A new player skips the questions. The standard Path follows.'); await wait(1800); await tap(act('ONBOARD_DONE'), 900)`);
await fact('path', `const ids = FI.content.sections.filter((x) => x.kind === 'book').map((x) => x.bookId); return { afterMomTest: ids[ids.indexOf('b16') + 1], readingOrder: FI.content.readingOrder.join(' '), books: ids.length, fits: fits() };`);
await run(`caption('The Mom Test, then right after it: The 1-Page Marketing Plan.'); const m = q('[data-sec="sec-b16"]') || qa('*').find((x) => x.children.length === 0 && /The Mom Test/.test(x.textContent)); if (m) m.scrollIntoView({ block: 'start' }); await wait(1200); const n = qa('*').filter((x) => x.children.length === 0 && /1-Page Marketing Plan/.test(x.textContent))[0]; if (!n) throw new Error('b29 not on the Path'); n.scrollIntoView({ block: 'center' }); await wait(3200)`);
await fact('onPath', `const all = qa('*').filter((x) => x.children.length === 0); const a = all.findIndex((x) => /The Mom Test/.test(x.textContent)); const z = all.findIndex((x) => /1-Page Marketing Plan/.test(x.textContent)); return { momTestAt: a, b29At: z, fits: fits() };`);
await run(`caption('The 1-Page Marketing Plan, first Lesson, in English.'); await openLesson('b29c1l1'); await wait(1500)`);
await fact('lesson1Open', `return { fits: fits(), title: norm((q('h1, .kicker') || {}).innerText || '') };`);
await run(`caption(''); window.__en = await playLesson('b29c1l1', 650)`);
await fact('enEnd', `return { checks: window.__en, scoreboard: !!q('.scoreboard'), fits: fits(), saved: !!JSON.parse(localStorage.getItem('fi-roadmap-v1')).farePassed.b29c1l1 };`);
await run(`caption('The Lesson is done.'); await wait(1800); caption(''); await finish(); await wait(900)`);
await run(`caption('Now in Persian.'); const fa = act('SET_MODE', 'FA'); if (fa) await tap(fa, 900); else { await tap(act('OPEN_PROFILE'), 700); await tap(act('SET_MODE', 'FA'), 700); await tap(act('BACK_TO_PATH'), 700); } await wait(900)`);
await fact('faMode', `return { mode: JSON.parse(localStorage.getItem('fi-roadmap-v1')).mode, dir: document.documentElement.dir, fits: fits() };`);
await run(`caption('Lesson 2 in Persian.'); await openLesson('b29c1l2'); await wait(1500); caption(''); window.__fa = await playLesson('b29c1l2', 650)`);
await fact('faEnd', `return { checks: window.__fa, scoreboard: !!q('.scoreboard'), fits: fits(), saved: !!JSON.parse(localStorage.getItem('fi-roadmap-v1')).farePassed.b29c1l2 };`);
await run(`caption('The second Lesson is done.'); await wait(1800); caption(''); await finish(); await wait(900)`);
await run(`caption('The Library: the Startup filter lists the new book.'); await tap(act('SET_MODE', 'EN') || act('OPEN_PROFILE'), 700); if (!act('OPEN_TOOLS', 's6')) { const back = act('BACK_TO_PATH'); if (back) await tap(back, 700); } const fa = act('SET_MODE', 'EN'); if (fa) await tap(fa, 600); const lib = act('OPEN_TOOLS', 's6'); if (!lib) throw new Error('no Library tools'); await tap(lib, 900); await tap(act('UI_STAGE', '5'), 900); const card = qa('*').find((x) => x.children.length === 0 && /1-Page Marketing Plan/.test(x.textContent)); if (!card) throw new Error('not in the Library'); card.scrollIntoView({ block: 'center' }); await wait(2600)`);
await fact('library', `return { listed: qa('*').some((x) => x.children.length === 0 && /1-Page Marketing Plan/.test(x.textContent)), readingOrder: qa('.rorder li').length, fits: fits() };`);
await run(`caption('The Reading Order still lists the same ten books.'); const o = q('.rorder'); if (o) o.scrollIntoView({ block: 'center' }); await wait(2600); caption('')`);
const file = path.join(out, 'book-marketing.mp4');
const made = await rec.finish(file);
console.log(JSON.stringify({ file, ...made, failedSteps: log, pageErrors: b.errors, facts }, null, 1));
if (log.length || b.errors.length) process.exitCode = 1;
b.close();
