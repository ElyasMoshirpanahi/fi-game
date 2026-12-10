// Issue #49: one end-to-end video on a small phone (360x640), with the game's sound.
//   own-values.mp4   the first Lesson asks for the player's yearly spending and capital; their own number shows at once;
//                    the values survive a reload; a Card shows its own line; the Profile holds and changes every value;
//                    an emptied field is forgotten
// node scripts/playtest/video-own-values.mjs <outDir> <debugPort>
// Needs ffmpeg on the PATH. Serve the repo first: python -m http.server 8766. GAME_URL overrides the address.
// <outDir> is created fresh: use a folder outside the repo. It edits localStorage inside its own fresh profile only.
import path from 'node:path';
import { launch } from './cdp-lib.mjs';
import { recorder, AUDIO_FLAGS } from './video-lib.mjs';
const out = process.argv[2];
const b = await launch(out, { port: +(process.argv[3] || 9603), width: 400, height: 720, flags: AUDIO_FLAGS });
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
  const saved = () => JSON.parse(localStorage.getItem('fi-roadmap-v1')).mine;
  const fits = () => document.documentElement.scrollWidth <= document.documentElement.clientWidth;
  // Type into a field one character at a time, as a thumb would.
  const type = async (key, text) => { const el = q('[data-mine="' + key + '"]'); if (!el) throw new Error('no field ' + key); el.scrollIntoView({ block: 'center' }); el.focus(); el.value = ''; el.dispatchEvent(new Event('input', { bubbles: true })); for (const ch of text) { el.value += ch; el.dispatchEvent(new Event('input', { bubbles: true })); await wait(110); } await wait(500); };
  // Go on through the Lesson until the own-values step or a Card with an own line is on screen.
  const until = async (sel) => { let guard = 60; while (!q(sel) && guard-- > 0) { const c = act('CONTINUE'); if (c) { await tap(c, 260); continue; } const a = qa('[data-action]').filter((x) => JSON.parse(x.getAttribute('data-action')).type === 'ANSWER' && !x.disabled); if (!a.length) throw new Error('stuck'); const st = FI.content.station('s1'); const k = st.items.find((i) => i.kind === 'check' && q('h2.prompt') && [i.prompt.en, i.fare && i.fare.en].includes(q('h2.prompt').innerText.replace(/\\s+/g, ' ').trim())); await tap(a.find((x) => k && JSON.parse(x.getAttribute('data-action')).value === k.answer) || a[0], 500); } if (!q(sel)) throw new Error('never reached ' + sel); };`;
const log = []; const facts = {};
const run = async (code) => { const r = await b.js(`${H}\ntry { ${code}; return 'ok'; } catch (e) { return 'FAILED: ' + e.message; }`); if (r !== 'ok') log.push(r + ' in: ' + code.slice(0, 70)); return r; };
const fact = async (name, code) => { facts[name] = await b.js(`${H}\n${code}`); };

await b.go(U + 1); await b.js(`localStorage.clear(); return 1;`); await b.go(U + Date.now()); await b.sleep(700);
rec.start();
await run(`caption('A new player opens the first Lesson.'); await wait(1800); await tap(act('OPEN_STATION', 's1'), 900)`);
await fact('firstCardNoLine', `return !q('.ownline');`);
await run(`caption('No value given yet: the Card shows only its example figure.'); await wait(2600); await until('[data-widget="own"]')`);
await run(`caption('The Lesson asks for your own numbers. Both fields can stay empty.'); await wait(3200)`);
await fact('askFits', `return { fits: fits(), fields: qa('[data-mine]').map((x) => x.getAttribute('data-mine')) };`);
await run(`caption('Yearly spending: 24000.'); await type('expenses', '24000')`);
await fact('ownNumber', `return q('.ownfacts').innerText;`);
await run(`caption('Your own number shows at once: 25 times your spending.'); await wait(3000); caption('Capital: 15000.'); await type('capital', '15000'); await wait(2400)`);
await fact('afterTyping', `return { saved: saved(), facts: q('.ownfacts').innerText, fits: fits() };`);
await b.go(U + Date.now()); await b.sleep(900);
await fact('afterReload', `return saved();`);
await run(`caption('The page was reloaded: the Lesson is where it was and the values are still there.'); await wait(3200); caption('Open the Lesson from its start.'); await tap(act('BACK_TO_PATH'), 800); await tap(act('OPEN_STATION', 's1'), 900)`);
await fact('cardLine', `return q('.ownline') ? q('.ownline').innerText : null;`);
await run(`if (!q('.ownline')) throw new Error('no own line'); caption('Now the same Card adds a line worked out from your capital.'); await wait(4200)`);
await run(`caption('The Profile holds every value.'); const back = act('BACK_TO_PATH'); if (back) await tap(back, 700); await tap(act('OPEN_PROFILE'), 900); q('[data-widget="own"]').scrollIntoView({ block: 'center' }); await wait(2600)`);
await fact('profile', `return { fits: fits(), fields: qa('[data-mine]').map((x) => x.getAttribute('data-mine') + '=' + x.value) };`);
await run(`caption('Add a name and an F-You Money number.'); await type('name', 'Sam'); await type('fuMoney', '9000'); await wait(1200)`);
await run(`caption('Empty a field and the game forgets that value.'); await type('capital', ''); await wait(2400); caption('')`);
await fact('atEnd', `return { saved: saved(), fits: fits() };`);
const file = path.join(out, 'own-values.mp4');
const made = await rec.finish(file);
console.log(JSON.stringify({ file, ...made, failedSteps: log, pageErrors: b.errors, facts }, null, 1));
b.close();
