// Issue #62: one end-to-end video on a small phone (360x640), with the game's sound.
//   book-body.mp4   onboarding shows six topics with "Body and mind" in English and in Persian and fits the phone;
//                   with it picked, Built From Broken (b32) is the first book after Basics; its first Lesson is played
//                   to the end in Persian and its second in English, with "not medical advice" at the bottom of the
//                   Lesson and the investment line back on the Path; the Library's stage 7 filter lists it
// node scripts/playtest/video-book-body.mjs <outDir> <debugPort>
// Needs ffmpeg on the PATH. Serve the repo first: python -m http.server 8783. GAME_URL overrides the address.
// <outDir> is created fresh: use a folder outside the repo. It edits localStorage inside its own fresh profile only.
import path from 'node:path';
import { launch } from './cdp-lib.mjs';
import { recorder, AUDIO_FLAGS } from './video-lib.mjs';
const out = process.argv[2];
const b = await launch(out, { port: +(process.argv[3] || 9663), width: 400, height: 720, flags: AUDIO_FLAGS });
const U = (process.env.GAME_URL || 'http://localhost:8783/index.html') + '?video=';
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
  const disc = () => norm(q('.disc').innerText);
  const onbFits = () => { const likes = acts('ONBOARD_LIKE'); const p = q('.onboardwall'); const off = [...likes, q('.onboardwall .btn.primary')].filter((el) => { el.scrollIntoView({ block: 'nearest' }); const r = el.getBoundingClientRect(); return r.left < 0 || r.right > innerWidth + 1 || r.top < 0 || r.bottom > innerHeight + 1; }).length; return { topics: likes.length, want: Object.keys(FI.engine.TOPICS).length, labels: likes.map((x) => norm(x.innerText)), off, fits: fits() && p.scrollWidth <= p.clientWidth + 1 }; };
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
const setMode = (m) => `const x = act('SET_MODE', '${m}'); if (x) await tap(x, 900); else { await tap(act('OPEN_PROFILE'), 700); await tap(act('SET_MODE', '${m}'), 700); await tap(act('BACK_TO_PATH'), 700); } await wait(700)`;

await b.go(U + 1); await b.js(`localStorage.clear(); return 1;`); await b.go(U + Date.now()); await b.sleep(700);
rec.start();
await run(`caption('A new player gets three questions. The topics now hold six choices.'); await wait(2400); q('.onboardwall').scrollTop = 9999; await wait(1600); q('.onboardwall').scrollTop = 0; await wait(600)`);
await fact('onbEN', `return onbFits();`);
await run(`caption('Pick "Body and mind".'); await tap(act('ONBOARD_LIKE', 'body'), 1400)`);
await run(`caption('The same screen in Persian.'); ${setMode('FA')}; await wait(1800)`);
await fact('onbFA', `return { ...onbFits(), dir: document.documentElement.dir, picked: JSON.parse(localStorage.getItem('fi-roadmap-v1') || '{"onboard":{}}').onboard };`);
await run(`caption('Show my Path.'); await tap(q('.onboardwall .btn.primary'), 1400)`);
await fact('path', `const ids = FI.engine.orderedSections(JSON.parse(localStorage.getItem('fi-roadmap-v1')), FI.content).filter((x) => x.kind === 'book').map((x) => x.bookId); const std = FI.content.sections.filter((x) => x.kind === 'book').map((x) => x.bookId); return { first: ids[0], standardLast: std[std.length - 1], likes: JSON.parse(localStorage.getItem('fi-roadmap-v1')).onboard.likes, disc: disc(), fits: fits() };`);
await run(`caption('Built From Broken is the first book after Basics.'); const n = ${leaf('/Built From Broken/')}; if (!n) throw new Error('b32 not on the Path'); n.scrollIntoView({ block: 'center' }); await wait(3000)`);
const play = async (lessonId, label, key) => {
  await run(`caption(${JSON.stringify(label)}); await openLesson('${lessonId}'); window.__disc = disc(); window.__first = norm((q('.ctext') || q('.card')).innerText); await wait(1500); caption('The line at the bottom: not medical advice.'); await wait(2400); caption(''); window.__n = await playLesson('${lessonId}', 650)`);
  await fact(key, `return { lesson: '${lessonId}', disc: window.__disc, discAtEnd: disc(), first: window.__first, checks: window.__n, scoreboard: !!q('.scoreboard'), fits: fits(), dir: document.documentElement.dir, saved: !!JSON.parse(localStorage.getItem('fi-roadmap-v1')).farePassed['${lessonId}'] };`);
  await run(`caption('The Lesson is done.'); await wait(1600); caption(''); await finish(); await wait(900); if (q('.onward')) await tap(act('CONTINUE'), 900)`); // the Lesson end's Back leads to the Path
  await fact(key + 'Path', `return { disc: disc(), path: !!q('.path, [data-circle]') };`);
};
await play('b32c1l1', 'Built From Broken, first Lesson, in Persian.', 'faLesson');
await run(`caption('Back on the Path the investment line returns. Now in English.'); await wait(1800); ${setMode('EN')}`);
await play('b32c1l2', 'Built From Broken, Lesson 2, in English.', 'enLesson');
await run(`caption('The Library: the stage 7 filter lists Built From Broken.'); if (!act('OPEN_TOOLS', 's6')) { const back = act('BACK_TO_PATH'); if (back) await tap(back, 700); } const lib = act('OPEN_TOOLS', 's6'); if (!lib) throw new Error('no Library tools'); await tap(lib, 900); await tap(act('UI_STAGE', '7'), 900); const card = ${leaf('/Built From Broken/')}; if (!card) throw new Error('not in the Library'); card.scrollIntoView({ block: 'center' }); await wait(2600); caption('')`);
await fact('library', `return { b32: !!${leaf('/Built From Broken/')}, books: qa('.rorder li').length, fits: fits() };`);
const file = path.join(out, 'book-body.mp4');
const made = await rec.finish(file);
// The run also fails when what it shows is not so.
const HEALTH = { en: 'Educational, not medical advice', fa: 'آموزشی است، نه توصیه پزشکی' };
const MONEY = { en: 'Educational, not investment advice', fa: 'آموزشی است، نه توصیه خرید' };
for (const k of ['onbEN', 'onbFA']) { const f = facts[k] || {}; if (f.topics !== 6 || f.topics !== f.want || f.off !== 0 || !f.fits) log.push(k + ': onboarding does not show six topics on the phone'); }
if (!(facts.onbEN && facts.onbEN.labels.includes('Body and mind'))) log.push('no "Body and mind" in English');
if (!(facts.onbFA && facts.onbFA.labels.includes('بدن و ذهن') && facts.onbFA.dir === 'rtl')) log.push('no "Body and mind" in Persian');
const p = facts.path || {};
if (p.first !== 'b32' || !(p.likes || []).includes('body')) log.push('b32 is not the first book with Body and mind picked');
if (p.standardLast !== 'b32') log.push('b32 is not last on the standard Path');
for (const [k, lang] of [['faLesson', 'fa'], ['enLesson', 'en']]) {
  const f = facts[k] || {};
  if (!(f.checks > 0 && f.scoreboard && f.saved)) log.push(k + ' did not end and save');
  if ((lang === 'fa') !== (f.dir === 'rtl')) log.push(k + ' in the wrong language');
  if (!(String(f.disc).includes(HEALTH[lang]) && !String(f.disc).includes(MONEY[lang]))) log.push(k + ': the Lesson does not show the health line');
  const back = facts[k + 'Path'] || {};
  if (!String(back.disc).includes(MONEY[lang])) log.push(k + ': the Path does not show the investment line after the Lesson');
}
if (!/(doctor|پزشک)/.test(String((facts.faLesson || {}).first))) log.push('the first Card does not name a doctor');
for (const [k, f] of Object.entries(facts)) if (f && f.fits === false) log.push(k + ' overflows sideways');
if (!(facts.library && facts.library.b32)) log.push('Library check failed');
console.log(JSON.stringify({ file, ...made, failedSteps: log, pageErrors: b.errors, facts }, null, 1));
if (log.length || b.errors.length) process.exitCode = 1;
b.close();
