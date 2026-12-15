// Issue #42, the Lesson pay: one end-to-end video on a small phone (360x640), with the game's sound.
//   10-lesson-pay.mp4   a clean Lesson ends on a Pick of three (25 Coins, 35% off the next Part, a Shard); the discount is
//                       taken, shown on the Machine screen and used by one purchase; a Lesson with a miss offers less,
//                       with a Heart as the third card; a save with an unopened Chest from the old version loads into
//                       the Pick; the Chest of a Circle pays 30 Coins; the Pick in Persian and in both languages
// node scripts/playtest/video-lesson-pay.mjs <outDir> <debugPort>
// Needs ffmpeg on the PATH. Serve the repo first: python -m http.server 8766. GAME_URL overrides the address.
// <outDir> is created fresh: use a folder outside the repo. It edits localStorage inside its own fresh profile only.
import fs from 'node:fs';
import path from 'node:path';
import { launch } from './cdp-lib.mjs';
import { recorder, AUDIO_FLAGS } from './video-lib.mjs';
const out = process.argv[2];
const b = await launch(out, { port: +(process.argv[3] || 9652), width: 400, height: 720, flags: AUDIO_FLAGS });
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
  const norm = (x) => x.replace(/\\s+/g, ' ').trim();
  const act = (type, value) => qa('[data-action]').find((x) => { const a = JSON.parse(x.getAttribute('data-action')); return a.type === type && (value === undefined || a.value === value) && x.getBoundingClientRect().width > 0 && !x.disabled; });
  const checkFor = (id, text) => FI.content.station(id).items.find((i) => i.kind === 'check' && [i.prompt.en, i.fare && i.fare.en].filter(Boolean).some((p) => norm(p) === text));
  // Play to the scoreboard. With miss, the first question that allows it is answered wrong once.
  const play = async (id, miss) => {
    let guard = 260;
    while (!q('.scoreboard') && guard-- > 0) {
      const cont = act('CONTINUE'); const prompt = q('h2.prompt');
      if (cont) { await tap(cont, 60); continue; }
      if (!prompt) throw new Error('stuck');
      const k = checkFor(id, norm(prompt.innerText)); if (!k) throw new Error('no check');
      if (k.type === 'order') { for (const i of k.answer) await tap(find('UI_ORDER_ADD', i), 60); await tap(qa('.station.run .actions .btn.primary')[0], 240); continue; }
      if (miss) { miss = false; await tap(find('ANSWER', k.type === 'tf' ? !k.answer : (k.answer + 1) % k.options.length), 300); }
      await tap(find('ANSWER', k.answer), 240);
    }
    await wait(900);
  };
  const saved = () => JSON.parse(localStorage.getItem('fi-roadmap-v1'));
  const today = () => Math.floor(Date.UTC(new Date().getFullYear(), new Date().getMonth(), new Date().getDate()) / 86400000);
  const save = (fn) => { const d = saved(); fn(d); localStorage.setItem('fi-roadmap-v1', JSON.stringify(d)); };
  const hscroll = () => document.documentElement.scrollWidth > document.documentElement.clientWidth;
  const look = () => { const d = saved(); return { cards: qa('.pickcard').map((x) => x.innerText.replace(/\\n+/g, ' | ') + (x.disabled ? ' (off)' : '')), inView: qa('.pickcard').every((x) => { const r = x.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && x.scrollWidth <= x.clientWidth; }), coins: d.coins, shards: d.shards, discount: d.discount, hearts: d.hearts.n, owed: d.owed, hscroll: hscroll() }; };
  const onward = async () => { let g = 5; while (!q('.onward') && g-- > 0) { const c = act('CONTINUE'); if (!c) break; await tap(c, 900); } await tap(act('BACK_TO_PATH'), 800); };`;
const log = []; const facts = {};
const run = async (code) => { const r = await b.js(`${H}\ntry { ${code}; return 'ok'; } catch (e) { return 'FAILED: ' + e.message; }`); if (r !== 'ok') log.push(r + ' in: ' + code.slice(0, 70)); return r; };
// A fact is measured and compared with what the spec says; a difference is a failed step.
const fact = async (name, code, want = {}) => {
  const got = await b.js(`${H}\n${code}`); facts[name] = got;
  for (const k of Object.keys(want)) if (!got || JSON.stringify(got[k]) !== JSON.stringify(want[k])) log.push(`${name}.${k}: wanted ${JSON.stringify(want[k])}, got ${JSON.stringify(got && got[k])}`);
  return got;
};
const edit = (code) => b.js(`${H}\nsave((d) => { ${code} }); return 1;`);
const shot = async (name) => { const r = await b.send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(out, name + '.png'), Buffer.from(r.result.data, 'base64')); };

await b.go(U + 1); await b.js(`localStorage.clear(); return 1;`); await b.go(U + Date.now()); await b.sleep(700);
// Onboarding answered, 100 Coins held. The first Circle of the first book was finished earlier, so its Chest waits and Hearts are on.
await edit(`d.onboard = { done: true, level: null, likes: [] }; d.coins = 100; d.earned = 100; d.hearts = { n: 5, at: null, day: today() }; const c = FI.content.sections.find((x) => x.circles).circles[0]; for (const l of c.lessons) { d.lit[l] = true; d.farePassed[l] = true; } d.lit[c.id] = true; d.xp = c.lessons.length * FI.content.LESSON_XP + c.xp;`);
await rec.go(U + Date.now()); await b.sleep(700);
rec.start();
// 1. a clean Lesson, the discount
await run(`caption('A Lesson with no wrong answer.'); await wait(1400); await tap(act('OPEN_STATION', 's1'), 600); await play('s1'); caption('First the scoreboard, as before.'); await wait(1800); await tap(act('CONTINUE'), 700)`);
const clean = await fact('cleanPick', `return look();`, { inView: true, hscroll: false, discount: 0, shards: 0 });
if (!clean || !clean.cards || clean.cards.length !== 3) log.push('clean Pick: wanted 3 cards');
await run(`caption('Then, instead of a chest: pick one. 25 Coins, 35% off the next Part, or a shard.'); await wait(3600)`);
await shot('pick-clean');
await run(`await tap(act('TAKE_PICK', 'discount'), 2200)`);
await fact('tookDiscount', `const d = look(); return { text: q('.chestwon').innerText, ...d };`, { discount: 35, shards: 0, coins: clean && clean.coins, owed: null, hscroll: false });
await shot('taken-discount');
await run(`caption('Level, streak and onward follow as before.'); await onward(); caption('')`);
// 2. the discount on the Machine screen
await run(`caption('The Money Machine shows the discount and the lower prices.'); await tap(act('OPEN_MACHINE'), 900); await wait(3200)`);
await fact('machine', `return { line: q('.discountline').innerText, buttons: qa('.part .btn').map((x) => x.innerText), hscroll: hscroll() };`, { line: 'Your next Part is 35% off.', hscroll: false });
await shot('machine-discount');
const c0 = await b.js(`${H}\nreturn saved().coins;`);
await run(`caption('An Index fund for 39 Coins, not 60. The discount is used up.'); await tap(act('BUY_PART', 'fund'), 2800)`);
await fact('bought', `const d = saved(); return { coins: d.coins, discount: d.discount, fund: d.machine.parts.fund, line: !!q('.discountline'), next: q('[data-part="fund"] .btn').innerText };`, { coins: c0 - 39, discount: 0, fund: 1, line: false, next: 'Buy · 69 Coins' });
await run(`await tap(act('BACK_TO_PATH'), 800)`);
// 3. a Lesson with a miss, Hearts on: the third card is a Heart
await run(`caption('A Lesson with one wrong answer: it costs a heart.'); await wait(1200); await tap(act('OPEN_STATION', 's2'), 600); await play('s2', true); await tap(act('CONTINUE'), 700)`);
const miss = await fact('missPick', `return look();`, { inView: true, hscroll: false, hearts: 4 });
if (!miss || !miss.cards || miss.cards.length !== 3 || !/heart/.test(miss.cards[2])) log.push('Pick after a miss: wanted a Heart as the third card');
await run(`caption('The Pick is smaller: 15 Coins or 20% off. The third card gives the heart back.'); await wait(3400)`);
await shot('pick-miss');
await run(`await tap(act('TAKE_PICK', 'heart'), 2200)`);
await fact('tookHeart', `const d = look(); return { text: q('.chestwon').innerText, ...d };`, { hearts: 5, coins: miss && miss.coins, discount: 0, owed: null });
await run(`caption(''); await onward()`);
// 4. an old save with an unopened Chest, at the end of a Lesson
await run(`caption('A clean Lesson again, and the page is closed before the pick.'); await tap(act('OPEN_STATION', 's3'), 600); await play('s3'); await tap(act('CONTINUE'), 900)`);
await edit(`d.owed = { lo: 15, hi: 40, gold: true }; delete d.discount;`);
const before = await b.js(`${H}\nreturn saved().coins;`);
await rec.go(U + Date.now()); await b.sleep(700);
await fact('oldSave', `const d = look(); return { picks: !!q('.pickcards'), ...d };`, { picks: true, coins: before, discount: 0 });
await run(`caption('A save from the old version, with a chest not yet opened, comes back to the pick.'); await wait(3200); await tap(act('TAKE_PICK', 'coins'), 3000)`);
await fact('tookCoins', `const d = look(); return { text: q('.chestwon').innerText.trim(), header: q('.coins .n').textContent, ...d };`, { coins: before + 25, shards: 0, owed: null, text: '+25' });
await run(`caption(''); await onward()`);
// 5. the Circle Chest
await run(`caption('The chest of a finished Circle pays 30 Coins, always. The amount is on it.'); const c = q('.cheststop.ready .cbtn'); if (!c) throw new Error('no ready chest'); c.scrollIntoView({ block: 'center', behavior: 'smooth' }); await wait(3000)`);
await shot('circle-chest');
const c1 = await b.js(`${H}\nreturn saved().coins;`);
await run(`await tap(q('.cheststop.ready .cbtn'), 3000)`);
await fact('circleChest', `return { coins: saved().coins, ready: qa('.cheststop.ready').length, hscroll: hscroll() };`, { coins: c1 + 30, ready: 0, hscroll: false });
// 6. Persian and both languages, with a discount already held
await run(`caption('A Lesson with a miss while 35% is held: the 20% card is off.'); await wait(1200)`);
await edit(`d.discount = 35; d.hearts = { n: 5, at: null, day: today() };`);
await rec.go(U + Date.now()); await b.sleep(700);
await run(`await tap(act('OPEN_STATION', 's4'), 600); await play('s4', true); await tap(act('CONTINUE'), 700)`);
const heldPick = await fact('heldPick', `return look();`, { inView: true, hscroll: false, discount: 35 });
if (!heldPick || !heldPick.cards || !/You already hold 35% off.*\(off\)/.test(heldPick.cards[1])) log.push('held discount: wanted the second card off');
await run(`caption('One discount is held at a time. 20% is no better than the 35% held.'); await wait(3200)`);
await shot('pick-held');
await run(`caption('The same in Persian.'); await tap(act('SET_MODE', 'FA'), 800); await wait(3200)`);
await fact('persian', `return { dir: document.documentElement.dir, ...look() };`, { dir: 'rtl', inView: true, hscroll: false }); await shot('pick-fa');
await run(`caption('And with both languages on.'); await tap(act('SET_MODE', 'BOTH'), 800); await wait(2400)`);
await fact('both', `return look();`, { inView: true, hscroll: false });
await run(`await tap(act('TAKE_PICK', 'coins'), 2800); caption('')`);
const file = path.join(out, '10-lesson-pay.mp4');
const made = await rec.finish(file);
console.log(JSON.stringify({ file, ...made, failedSteps: log, pageErrors: b.errors, facts }, null, 1));
b.close();
