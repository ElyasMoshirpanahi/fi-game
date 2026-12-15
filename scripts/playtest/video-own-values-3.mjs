// Issue #65: one video on a small phone (360x640), with the game's sound, of Basics 4 and books 25 and 26 using the
// player's own values.
//   own-values-3.mp4   the player sets capital 12,000 and yearly spending 30,000 in the first Lesson; then every changed
//                      Lesson is played through: each ask and each Card with an own line stops on screen; the last
//                      Lesson is shown again in Persian
// node scripts/playtest/video-own-values-3.mjs <outDir> <debugPort>
// Needs ffmpeg on the PATH. Serve the repo first: python -m http.server 8786. GAME_URL overrides the address.
// <outDir> is created fresh: use a folder outside the repo. It edits localStorage inside its own fresh profile only.
import path from 'node:path';
import { launch } from './cdp-lib.mjs';
import { recorder, AUDIO_FLAGS } from './video-lib.mjs';
const out = process.argv[2];
const b = await launch(out, { port: +(process.argv[3] || 9666), width: 400, height: 720, flags: AUDIO_FLAGS });
const U = (process.env.GAME_URL || 'http://localhost:8786/index.html') + '?video=';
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
  const act = (type, value) => qa('[data-action]').find((x) => { const a = JSON.parse(x.getAttribute('data-action')); return a.type === type && (value === undefined || a.value === value) && x.getBoundingClientRect().width > 0 && !x.disabled; });
  const saved = () => JSON.parse(localStorage.getItem('fi-roadmap-v1')).mine;
  const fits = () => document.documentElement.scrollWidth <= document.documentElement.clientWidth;
  const drag = async (key, to) => { const el = q('input[type=range][data-mine="' + key + '"]'); if (!el) throw new Error('no slider ' + key); el.scrollIntoView({ block: 'center' }); const goal = FI.engine.mineStop(key, to); let at = +el.value; const by = Math.max(1, Math.round(Math.abs(goal - at) / 24)); while (at !== goal) { at += Math.sign(goal - at) * Math.min(by, Math.abs(goal - at)); el.value = at; el.dispatchEvent(new Event('input', { bubbles: true })); await wait(45); } await wait(500); };
  const norm = (x) => x.replace(/\\s+/g, ' ').trim();
  // One step on in a Lesson: Continue, or the right answer to the Check on screen.
  const advance = async (id) => {
    const st = FI.content.station(id);
    if (q('.onward') || q('.picktaken')) return 'end'; // the Lesson is played; the Pick at its end is not this video's subject
    const pick = q('.pickcards') && qa('.pickcards [data-action]').find((x) => !x.disabled); if (pick) { await tap(pick, 900); return 'go'; }
    const chest = act('OPEN_CHEST'); if (chest) { await tap(chest, 300); return 'go'; }
    const cont = act('CONTINUE'); if (cont) { await tap(cont, 260); return 'go'; }
    const prompt = q('h2.prompt');
    if (!prompt) return 'stuck';
    const text = norm(prompt.innerText);
    const k = st.items.find((i) => i.kind === 'check' && [i.prompt.en, i.prompt.fa, i.fare && i.fare.en, i.fare && i.fare.fa].filter(Boolean).some((p) => norm(p) === text));
    if (!k) throw new Error('no check for: ' + text.slice(0, 50));
    if (k.type === 'order') { for (const i of k.answer) { await tap(act('UI_ORDER_ADD', i), 120); } await tap(qa('.station.run .actions .btn.primary')[0], 500); }
    else await tap(qa('[data-action]').find((x) => { const a = JSON.parse(x.getAttribute('data-action')); return a.type === 'ANSWER' && a.value === k.answer && !x.disabled; }), 500);
    return 'go';
  };
  // Open a book Lesson as a player does: its Circle on the Path, its dot, then Start.
  const openLesson = async (id) => {
    if (q('.station.run')) await tap(act('BACK_TO_PATH'), 600);
    if (/^s[0-9]$/.test(id)) { const open = act('OPEN_STATION', id); if (!open) throw new Error('no button for ' + id); await tap(open, 600); for (let i = 0; i < 40 && !q('.station.run'); i++) await wait(150); if (!q('.station.run')) throw new Error('not opened ' + id); return; }
    const c = FI.content.circleOf(id); const circle = q('[data-circle="' + c.id + '"] .ubtn');
    if (!circle) throw new Error('no circle for ' + id);
    await tap(circle, 500);
    const dot = act('UI_PICK_LESSON', id); if (dot) await tap(dot, 400);
    await tap(act('OPEN_STATION', id), 600);
    for (let i = 0; i < 40 && !q('.station.run'); i++) await wait(150);
    if (!q('.station.run')) throw new Error('not opened ' + id);
  };
  // Play the Lesson to its end; stop on every ask and every own line.
  const playLesson = async (id, hold) => {
    const seen = []; let guard = 80;
    while (guard-- > 0) {
      const own = q('.station.run [data-widget="own"]'); const line = q('.station.run .ownline');
      if (own) { own.scrollIntoView({ block: 'center' }); seen.push('ask: ' + qa('input[type=range][data-mine]').map((x) => x.getAttribute('data-mine') + '=' + norm(q('[data-own-out="' + x.getAttribute('data-mine') + '"]').textContent)).join(', ')); await wait(hold); }
      else if (line) { line.scrollIntoView({ block: 'center' }); seen.push(norm(line.innerText)); await wait(hold); }
      if (!fits()) seen.push('SIDEWAYS SCROLL');
      const r = await advance(id); if (r === 'end') return seen; if (r === 'stuck') throw new Error('stuck in ' + id);
    }
    throw new Error('never ended ' + id);
  };`;
const log = []; const facts = {};
const run = async (code) => { const r = await b.js(`${H}\ntry { ${code}; return 'ok'; } catch (e) { return 'FAILED: ' + e.message; }`); if (r !== 'ok') log.push(r + ' in: ' + code.slice(0, 70)); return r; };
const fact = async (name, code) => { facts[name] = await b.js(`${H}\ntry { ${code} } catch (e) { return 'FAILED: ' + e.message; }`); if (String(facts[name]).startsWith('FAILED')) log.push(name + ': ' + facts[name]); };

await b.go(U + 1); await b.js(`localStorage.clear(); return 1;`); await b.go(U + Date.now()); await b.sleep(700);
rec.start();
await run(`caption('Set your own numbers once, in the first Lesson.'); await wait(1400); await tap(act('ONBOARD_DONE'), 700); await tap(act('OPEN_STATION', 's1'), 900); let n = 60; while (!q('[data-widget="own"]') && n-- > 0) { const r = await advance('s1'); if (r !== 'go') break; } if (!q('[data-widget="own"]')) throw new Error('no ask in s1')`);
await run(`caption('Yearly spending 30,000 and capital 12,000.'); await drag('expenses', 30000); await drag('capital', 12000); await wait(1200)`);
await fact('values', `return saved();`);
const LESSONS = [
  ['s4', 'Getting Better: log your net worth every 3 months.'],
  ['b25c2l1', 'Antifragile: the barbell, 90 safe and 10 in bets.'],
  ['b26c1l3', 'Poor Charlie: invert before each net worth log.'],
]; // the last one is played again in Persian
for (const [id, text] of LESSONS) {
  await run(`caption(${JSON.stringify(text)}); await openLesson('${id}'); await wait(1200); caption('')`);
  await fact(id, `return await playLesson('${id}', 2600);`);
}
await run(`caption('The same Lesson in Persian.'); await tap(act('BACK_TO_PATH'), 600); const m = act('SET_MODE', 'FA'); if (m) await tap(m, 600); else throw new Error('no FA switch on the Path'); caption('')`);
const LAST = LESSONS[LESSONS.length - 1][0];
await fact(LAST + ' FA', `await openLesson('${LAST}'); return await playLesson('${LAST}', 3000);`);
await fact('atEnd', `return { saved: saved(), fits: fits() };`);
const file = path.join(out, 'own-values-3.mp4');
const made = await rec.finish(file);
console.log(JSON.stringify({ file, ...made, failedSteps: log, pageErrors: b.errors, facts }, null, 1));
b.close();
