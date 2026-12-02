// Issue #41, the Money Machine: one end-to-end video on a small phone (360x640), with the game's sound.
//   9-money-machine.mp4   the Machine panel above the first Section; the Machine screen with three Parts; Parts bought
//                         with Coins and the Gauge rising against the Daily cost; two days away paid on return and
//                         counted up; nine days away paid for three days only; the Gauge at the Daily cost names
//                         independence, in English and in Persian
// node scripts/playtest/video-machine.mjs <outDir> <debugPort>
// Needs ffmpeg on the PATH. Serve the repo first: python -m http.server 8766. GAME_URL overrides the address.
// <outDir> is created fresh: use a folder outside the repo. It edits localStorage inside its own fresh profile only.
import path from 'node:path';
import { launch } from './cdp-lib.mjs';
import { recorder, AUDIO_FLAGS } from './video-lib.mjs';
const out = process.argv[2];
const b = await launch(out, { port: +(process.argv[3] || 9651), width: 400, height: 720, flags: AUDIO_FLAGS });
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
  const today = () => Math.floor(Date.UTC(new Date().getFullYear(), new Date().getMonth(), new Date().getDate()) / 86400000);
  const save = (fn) => { const d = JSON.parse(localStorage.getItem('fi-roadmap-v1')); fn(d); localStorage.setItem('fi-roadmap-v1', JSON.stringify(d)); };
  const hscroll = () => document.documentElement.scrollWidth > document.documentElement.clientWidth;`;
const log = []; const facts = {};
const run = async (code) => { const r = await b.js(`${H}\ntry { ${code}; return 'ok'; } catch (e) { return 'FAILED: ' + e.message; }`); if (r !== 'ok') log.push(r + ' in: ' + code.slice(0, 70)); return r; };
const fact = async (name, code) => { facts[name] = await b.js(`${H}\n${code}`); };
const edit = (code) => b.js(`${H}\nsave((d) => { ${code} }); return 1;`);

await b.go(U + 1); await b.js(`localStorage.clear(); return 1;`); await b.go(U + Date.now()); await b.sleep(700);
// A player with 340 Coins from earlier Lessons and no machine yet.
await edit(`d.coins = 340; d.earned = 340; d.hearts = { n: 5, at: null, day: today() };`);
await rec.go(U + Date.now()); await b.sleep(700);
rec.start();
await fact('start', `return { panel: !!q('.machinepanel.inmain'), abovePath: q('.machinepanel.inmain').compareDocumentPosition(q('.sections')) === Node.DOCUMENT_POSITION_FOLLOWING, gauge: q('.machinepanel.inmain .gaugeline').innerText, hscroll: hscroll() };`);
await run(`caption('The Money Machine sits on the Path, above the first Section. Its Gauge: income a day against the Daily cost of 40 Coins.'); q('.machinepanel.inmain').scrollIntoView({ block: 'center', behavior: 'smooth' }); await wait(4200)`);
await run(`caption('Three Parts. Each shows how many you own, what one pays a day, and its price.'); await tap(act('OPEN_MACHINE'), 900); await wait(3600)`);
await fact('screen', `return { parts: qa('.part').map((x) => x.innerText.replace(/\\n/g, ' ')), hscroll: hscroll() };`);
await run(`caption('Buy an Index fund: 60 Coins, 2 a day.'); await tap(act('BUY_PART', 'fund'), 1800)`);
await run(`caption('A Rented flat: 200 Coins, 8 a day. The Gauge climbs.'); await tap(act('BUY_PART', 'flat'), 2200)`);
await run(`caption('The next Index fund costs 15% more: 69 Coins.'); await wait(1600); await tap(act('BUY_PART', 'fund'), 2200)`);
await fact('bought', `const d = JSON.parse(localStorage.getItem('fi-roadmap-v1')); return { parts: d.machine.parts, coins: d.coins, header: q('.coins .n').textContent, gauge: q('.gaugeline').innerText, firmDisabled: !!qa('[data-part="firm"] .btn[disabled]').length };`);
await run(`caption('Not enough Coins for a Small business yet: its button is off.'); q('[data-part="firm"]').scrollIntoView({ block: 'center', behavior: 'smooth' }); await wait(2600); await tap(act('BACK_TO_PATH'), 900); q('.machinepanel.inmain').scrollIntoView({ block: 'center' }); await wait(2400)`);
// Two days pass: the machine last paid two days ago.
await edit(`d.machine.day = today() - 2;`);
await rec.go(U + Date.now()); await b.sleep(400);
await fact('away2', `await wait(3000); const d = JSON.parse(localStorage.getItem('fi-roadmap-v1')); return { shown: !!q('.machinereturn'), title: q('.machinewon') ? q('.machinewon').innerText : null, days: q('.machinereturn p') ? q('.machinereturn p').innerText : null, coins: d.coins, day: d.machine.day === today() };`);
await run(`if (!q('.machinereturn')) throw new Error('no return screen'); caption('Two days later. The machine paid for both days: 12 a day.'); await wait(1600); await tap(act('DISMISS_MACHINE_NOTE'), 1400)`);
await fact('collected', `return { closed: !q('.machinereturn'), header: q('.coins .n').textContent };`);
// Nine days pass: only three of them pay.
await edit(`d.machine.day = today() - 9;`);
await rec.go(U + Date.now()); await b.sleep(400);
await fact('away9', `await wait(3000); const d = JSON.parse(localStorage.getItem('fi-roadmap-v1')); return { title: q('.machinewon') ? q('.machinewon').innerText : null, days: q('.machinereturn p') ? q('.machinereturn p').innerText : null, coins: d.coins };`);
await run(`if (!q('.machinereturn')) throw new Error('no return screen'); caption('Nine days away pay for three days only: 36 Coins, not 108.'); await wait(1600); await tap(act('DISMISS_MACHINE_NOTE'), 1200)`);
// The page stays open past midnight: the clock in the page moves on a day, then the player taps the machine panel.
// The tap still opens the Machine screen, and the return screen sits on top of it.
await run(`const Real = Date; const shift = 86400000; class Later extends Real { constructor(...a) { if (a.length) super(...a); else super(Real.now() + shift); } static now() { return Real.now() + shift; } } window.Date = Later;
  caption('The page was left open past midnight. The first tap of the new day:'); q('.machinepanel.inmain').scrollIntoView({ block: 'center', behavior: 'smooth' }); await wait(2400); await tap(act('OPEN_MACHINE'), 600)`);
await fact('midnight', `await wait(2600); const d = JSON.parse(localStorage.getItem('fi-roadmap-v1')); return { screen: !!q('main.machine'), shown: !!q('.machinereturn'), title: q('.machinewon') ? q('.machinewon').innerText : null, days: q('.machinereturn p') ? q('.machinereturn p').innerText : null, coins: d.coins };`);
await run(`if (!q('.machinereturn') || !q('main.machine')) throw new Error('tap lost or no return screen'); caption('The tap still opened the machine, and one day of income came first.'); await wait(1600); await tap(act('DISMISS_MACHINE_NOTE'), 1200)`);
// Later on: enough Parts for income to reach the Daily cost.
await edit(`d.machine = { parts: { fund: 2, flat: 2, firm: 1 }, day: today() };`);
await rec.go(U + Date.now()); await b.sleep(400);
await run(`caption('Later: 40 Coins a day, the Daily cost. The machine pays for the day.'); q('.machinepanel.inmain').scrollIntoView({ block: 'center', behavior: 'smooth' }); await wait(3800)`);
await fact('free', `return { returnShown: !!q('.machinereturn'), free: !!q('.machinepanel.inmain .gauge.free'), text: q('.machinepanel.inmain .gauge').innerText.replace(/\\n/g, ' ') };`);
await run(`caption('The same in Persian.'); await tap(act('SET_MODE', 'FA'), 900); q('.machinepanel.inmain').scrollIntoView({ block: 'center' }); await wait(2600); await tap(act('OPEN_MACHINE'), 900); await wait(3200)`);
await fact('fa', `return { dir: document.documentElement.dir, gauge: q('.gauge').innerText.replace(/\\n/g, ' '), parts: qa('.part b').map((x) => x.innerText), hscroll: hscroll() };`);
await run(`caption('And both languages.'); await tap(act('SET_MODE', 'BOTH'), 900); await wait(2600); await tap(act('BACK_TO_PATH'), 900); caption('')`);
await fact('both', `return { panel: !!q('.machinepanel.inmain'), hscroll: hscroll() };`);
const file = path.join(out, '9-money-machine.mp4');
const made = await rec.finish(file);
console.log(JSON.stringify({ file, ...made, failedSteps: log, pageErrors: b.errors, facts }, null, 1));
b.close();
