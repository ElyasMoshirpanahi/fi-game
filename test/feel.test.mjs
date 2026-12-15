import { describe, it, expect, beforeEach, beforeAll } from 'vitest';
import { loadModules, readIndex } from './load.mjs';
import { reducer } from './helpers.mjs';

// Issue #45: a right answer sounds one step higher per right answer in a row, and the pressed button squashes.
// fx runs against a small fake of the page: an AudioContext that records pitches, and buttons in their boxes.
let FI, R;
let freqs, contexts, reduced, listeners, boxes;

const param = () => ({ value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} });
class FakeAudio {
  constructor() { contexts += 1; this.currentTime = 0; this.destination = {}; this.state = 'running'; }
  createOscillator() {
    const o = { type: '', frequency: param(), connect: (g) => g, start: () => freqs.push(o.frequency.value), stop() {} };
    return o;
  }
  createGain() { return { gain: param(), connect: (x) => x }; }
}
const classes = () => { const set = new Set(); return { add: (c) => set.add(c), remove: (c) => set.delete(c), contains: (c) => set.has(c) }; };
// A box (.opts, .tf, ...) with its buttons, as one paint of the page leaves it.
function paint(layout) {
  boxes = Object.entries(layout).map(([name, n]) => {
    const box = { name, classList: classes() };
    box.classList.add(name);
    box.buttons = Array.from({ length: n }, () => {
      const b = { classList: classes(), offsetWidth: 1 };
      b.closest = (sel) => (sel === 'button' ? b : box);
      return b;
    });
    box.querySelectorAll = () => box.buttons;
    return box;
  });
  return boxes;
}
const boxNamed = (name) => boxes.find((b) => b.name === name) || null;
const all = () => boxes.flatMap((b) => b.buttons);
const squashed = () => all().filter((b) => b.classList.contains('squash'));
const press = (el) => listeners.click.forEach((f) => f({ target: el }));

beforeAll(() => {
  const pen = new Proxy({}, { get: () => () => {} });
  globalThis.window = { innerWidth: 360, innerHeight: 640, AudioContext: FakeAudio, addEventListener() {}, matchMedia: () => ({ matches: reduced }) };
  globalThis.requestAnimationFrame = () => 0;
  globalThis.document = {
    documentElement: {}, body: { appendChild() {}, classList: classes() },
    addEventListener: (type, f) => { (listeners[type] = listeners[type] || []).push(f); },
    createElement: () => ({ setAttribute() {}, getContext: () => pen }),
    querySelector: (sel) => {
      const m = sel.match(/^main \.(\w+)( button)?$/);
      const box = m && boxNamed(m[1]);
      return box ? (m[2] ? box.buttons[0] : box) : null;
    },
    querySelectorAll: () => [],
  };
});
let fx;
beforeEach(() => {
  freqs = []; contexts = 0; reduced = false; listeners = {}; boxes = [];
  FI = loadModules(['content', 'engine', 'store', 'render', 'fx']);
  R = reducer(FI.engine, FI.content);
  fx = FI.fx;
});

const on = (combo, extra = {}) => ({ combo, muted: false, mode: 'EN', ...extra });
// The pitch of a right answer is its lowest, first note; in semitones above the C of the first answer.
const step = (state, events = ['correct']) => { freqs = []; fx.run(events, state); return Math.round(12 * Math.log2(freqs[0] / 523.25)); };

describe('climbing Combo pitch', () => {
  it('goes one step of a major scale per right answer in a row, and stops after 10 steps', () => {
    expect([1, 2, 3, 4, 8, 10, 11, 15].map((n) => step(on(n)))).toEqual([0, 2, 4, 5, 12, 16, 16, 16]);
  });

  it('keeps the chord: the three notes move together', () => {
    step(on(2));
    expect(freqs.map((f) => Math.round(f))).toEqual([587, 740, 1175]);
  });

  it('starts again after a wrong answer, from the Combo the engine holds', () => {
    let s = R(FI.engine.initial(), { type: 'OPEN_STATION', value: 's1' });
    const heard = []; let guard = 100;
    const plan = [true, true, false, true];
    while (plan.length && guard-- > 0) {
      if (s.phase === 'card') { s = R(s, { type: 'RATE', value: 'knew' }); continue; }
      if (s.phase !== 'check') { s = R(s, { type: 'CONTINUE' }); continue; }
      const k = FI.content.item('s1', s.current); const right = plan.shift();
      const wrong = k.type === 'tf' ? !k.answer : k.type === 'order' ? [...k.answer].reverse() : (k.answer + 1) % k.options.length;
      s = R(s, { type: 'ANSWER', value: right ? k.answer : wrong });
      if (right) heard.push(step(s, s.events)); else s = R(s, { type: 'ANSWER', value: wrong });
    }
    expect(heard).toEqual([0, 2, 0]);
  });

  it('creates no oscillator with Sound off', () => {
    fx.tap({ type: 'ANSWER', value: 0 }, on(3, { muted: true }));
    fx.run(['correct', 'combo'], on(3, { muted: true }));
    fx.run(['wrong'], on(0, { muted: true }));
    expect(freqs).toEqual([]);
    expect(contexts).toBe(0);
  });
});

describe('squash', () => {
  const answer = (el, type = 'ANSWER', events = ['correct'], state = on(1)) => {
    press(el); fx.tap({ type, value: 0 }, state);
    return () => fx.run(events, state);
  };

  it('lands on the button that stands where the pressed one was, after the repaint', () => {
    for (const [box, type] of [['opts', 'ANSWER'], ['tf', 'REVIEW_ANSWER'], ['buckets', 'SORT_DROP']]) {
      paint({ [box]: 3 });
      const done = answer(boxNamed(box).buttons[1], type);
      paint({ [box]: 3 });
      done();
      expect(squashed(), box).toEqual([boxNamed(box).buttons[1]]);
    }
  });

  it('a wrong answer squashes too', () => {
    paint({ opts: 3 });
    const done = answer(boxNamed('opts').buttons[2], 'ANSWER', ['wrong'], on(0));
    paint({ opts: 3 });
    done();
    expect(squashed()).toEqual([boxNamed('opts').buttons[2]]);
  });

  it('a lock or check button that leaves passes the squash to the button that takes its place', () => {
    paint({ actions: 1 });
    const done = answer(boxNamed('actions').buttons[0]);
    paint({ feedback: 1 });
    done();
    expect(squashed()).toEqual([boxNamed('feedback').buttons[0]]);
  });

  it('happens once, and not for a tap that is no answer', () => {
    paint({ opts: 3 });
    const done = answer(boxNamed('opts').buttons[0]);
    done();
    paint({ opts: 3 });
    fx.run(['correct'], on(2));
    expect(squashed()).toEqual([]);
    press(boxNamed('opts').buttons[0]); fx.tap({ type: 'UI_ORDER_ADD', value: 0 }, on(1));
    fx.run(['bookmark'], on(1));
    expect(squashed()).toEqual([]);
  });

  it('in a Fare squashes nothing: the answer brings the next question, and no option there was pressed', () => {
    paint({ opts: 3 });
    const done = answer(boxNamed('opts').buttons[1], 'ANSWER', ['correct'], on(1, { screen: 'station', phase: 'fare' }));
    paint({ opts: 3 });
    done();
    expect(squashed()).toEqual([]);
  });

  it('adds no class with reduced motion', () => {
    reduced = true;
    paint({ opts: 3 });
    answer(boxNamed('opts').buttons[0])();
    expect(squashed()).toEqual([]);
  });

  it('is a 300 ms animation in the style sheet', () => {
    const page = readIndex();
    expect(page).toMatch(/\.squash \{ animation: squash \.3s/);
    expect(page).toMatch(/@keyframes squash \{/);
  });
});
