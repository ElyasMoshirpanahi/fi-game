// Issue #51: one end-to-end video on a small phone (360x640), with the game's sound.
//   onboarding.mp4   a new player gets three questions on the Path; the answers reorder the book Sections; the order
//                    survives a reload and the questions do not come back; the Profile opens them again
// node scripts/playtest/video-onboarding.mjs <outDir> <debugPort>
// Needs ffmpeg on the PATH. Serve the repo first: python -m http.server 8766. GAME_URL overrides the address.
// <outDir> is created fresh: use a folder outside the repo. It edits localStorage inside its own fresh profile only.
import path from 'node:path';
import { launch } from './cdp-lib.mjs';
import { recorder, AUDIO_FLAGS } from './video-lib.mjs';
const out = process.argv[2];
const b = await launch(out, { port: +(process.argv[3] || 9604), width: 400, height: 720, flags: AUDIO_FLAGS });
const U = (process.env.GAME_URL || 'http://localhost:8766/index.html') + '?video=';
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
  const saved = () => JSON.parse(localStorage.getItem('fi-roadmap-v1'));
  const fits = () => document.documentElement.scrollWidth <= document.documentElement.clientWidth;
  const books = () => qa('.sections .sec.book').slice(0, 6).map((x) => x.getAttribute('aria-label'));
  const type = async (key, text) => { const el = q('.onboardwall [data-mine="' + key + '"]'); if (!el) throw new Error('no field ' + key); el.focus(); el.value = ''; for (const ch of text) { el.value += ch; el.dispatchEvent(new Event('input', { bubbles: true })); await wait(120); } await wait(500); };
  const slow = async (y, ms) => { const from = scrollY; const steps = 30; for (let i = 1; i <= steps; i++) { scrollTo(0, from + (y - from) * i / steps); await wait(ms / steps); } };`;
const log = []; const facts = {};
const run = async (code) => { const r = await b.js(`${H}\ntry { ${code}; return 'ok'; } catch (e) { return 'FAILED: ' + e.message; }`); if (r !== 'ok') log.push(r + ' in: ' + code.slice(0, 70)); return r; };
const fact = async (name, code) => { facts[name] = await b.js(`${H}\n${code}`); };

await b.go(U + 1); await b.js(`localStorage.clear(); return 1;`); await b.go(U + Date.now()); await b.sleep(900);
rec.start();
await fact('first', `const w = q('.onboardwall'); const r = w ? w.getBoundingClientRect() : null; return { wall: !!w, fits: fits(), inView: r ? r.top >= 0 && r.bottom <= innerHeight + 1 : null, scrolls: w ? w.scrollHeight > w.clientHeight : null, standard: books() };`);
await run(`if (!q('.onboardwall')) throw new Error('no questions'); caption('A new player: three short questions before the Path.'); await wait(3200)`);
await run(`caption('Name: Sam.'); await type('name', 'Sam')`);
await run(`caption('Experience: I already invest.'); await tap(act('ONBOARD_LEVEL', 'investor'), 1400)`);
await fact('nameKept', `return q('.onboardwall [data-mine="name"]').value;`);
await run(`caption('Topics first: startups, and habits.'); await tap(act('ONBOARD_LIKE', 'startup'), 900); await tap(act('ONBOARD_LIKE', 'habits'), 1400)`);
await run(`caption('Show my Path.'); await tap(act('ONBOARD_DONE'), 1200); if (q('.onboardwall')) throw new Error('questions still open')`);
await fact('ordered', `return { note: (q('.orderednote') || {}).innerText, books: books(), saved: saved().onboard, name: saved().mine.name, fits: fits() };`);
await run(`caption('The Path says what changed. Basics stays first.'); q('.orderednote').scrollIntoView({ block: 'center' }); await wait(3400)`);
await run(`caption('Then the startup and habits books, ahead of the rest.'); const sec = qa('.sections .sec.book')[0]; await slow(sec.getBoundingClientRect().top + scrollY - 150, 1600); await wait(2600); const sec2 = qa('.sections .sec.book')[1]; await slow(sec2.getBoundingClientRect().top + scrollY - 150, 2200); await wait(2200)`);
await b.go(U + Date.now()); await b.sleep(1000);
await fact('afterReload', `return { wall: !!q('.onboardwall'), books: books() };`);
await run(`caption('After a reload the questions do not come back and the order holds.'); await wait(3200)`);
await run(`caption('The Profile shows the order and opens the questions again.'); await tap(act('OPEN_PROFILE'), 900); act('OPEN_ONBOARD').scrollIntoView({ block: 'center' }); await wait(2600); await tap(act('OPEN_ONBOARD'), 1200); if (!q('.onboardwall')) throw new Error('questions did not open')`);
await run(`caption('Drop habits, keep startups.'); await tap(act('ONBOARD_LIKE', 'habits'), 1200); await tap(act('ONBOARD_DONE'), 1400); caption('')`);
await fact('atEnd', `return { saved: saved().onboard, wall: !!q('.onboardwall'), fits: fits() };`);
const file = path.join(out, 'onboarding.mp4');
const made = await rec.finish(file);
console.log(JSON.stringify({ file, ...made, failedSteps: log, pageErrors: b.errors, facts }, null, 1));
b.close();
