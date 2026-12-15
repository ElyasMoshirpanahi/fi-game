import { describe, it, expect, beforeAll } from 'vitest';
import { loadModules } from './load.mjs';
import { reducer } from './helpers.mjs';

// Issue #51: onboarding. Three questions (name, experience, topics) set the order of the book Sections on the Path.
// Picked topics come first, topics the experience already covers come last, the rest keep the standard order.
let FI, R, E, root;
const html = (s) => { FI.render.render(root, s, FI.content); return root.innerHTML; };
const q = (action) => JSON.stringify(action).replace(/"/g, '&quot;');
const say = (level, likes) => ({ ...E.initial(), onboard: { done: true, level, likes } });

beforeAll(() => {
  globalThis.document = { documentElement: { lang: '', dir: '' } };
  globalThis.CSS = { escape: (x) => x };
  FI = loadModules(['content', 'engine', 'store', 'render']);
  E = FI.engine; R = reducer(E, FI.content);
  root = { innerHTML: '', querySelector: () => null, querySelectorAll: () => [] };
});

describe('The answers', () => {
  it('start empty and are saved with the progress', () => {
    expect(E.initial().onboard).toEqual({ done: false, level: null, likes: [] });
    expect(E.DURABLE).toContain('onboard');
    expect(E.DURABLE).not.toContain('onboardOpen');
  });

  it('one experience level at a time; a topic is picked by a tap and dropped by the next', () => {
    let s = R(E.initial(), { type: 'ONBOARD_LEVEL', value: 'saver' });
    s = R(s, { type: 'ONBOARD_LEVEL', value: 'investor' });
    s = R(s, { type: 'ONBOARD_LIKE', value: 'startup' });
    s = R(s, { type: 'ONBOARD_LIKE', value: 'habits' });
    s = R(s, { type: 'ONBOARD_LIKE', value: 'startup' });
    expect(s.onboard).toEqual({ done: false, level: 'investor', likes: ['habits'] });
  });

  it('an unknown level or topic changes nothing', () => {
    let s = R(E.initial(), { type: 'ONBOARD_LEVEL', value: 'expert' });
    s = R(s, { type: 'ONBOARD_LIKE', value: 'crypto' });
    expect(s.onboard).toEqual({ done: false, level: null, likes: [] });
  });

  it('a save with the answers loads, and a broken one is refused', () => {
    expect(E.badKeys(say('saver', ['index', 'startup']))).not.toContain('onboard');
    expect(E.badKeys(say('expert', []))).toContain('onboard');
    expect(E.badKeys(say(null, ['index', 'index']))).toContain('onboard');
    expect(E.badKeys({ ...E.initial(), onboard: { done: true } })).toContain('onboard');
  });
});

describe('The order of the Path', () => {
  it('is the standard order until something is said', () => {
    expect(E.orderedSections(E.initial(), FI.content)).toBe(FI.content.sections);
    expect(E.orderedSections({}, FI.content)).toBe(FI.content.sections);
  });

  it('keeps Basics first and every Section on the Path, whatever is said', () => {
    const got = E.orderedSections(say('investor', ['startup', 'habits']), FI.content);
    expect(got[0].kind).toBe('basics');
    expect(got.map((x) => x.id).sort()).toEqual(FI.content.sections.map((x) => x.id).sort());
  });

  // The books fall into three groups: picked topics, the rest, and what the experience covers. Inside a group the
  // standard order holds (the standard order is a curated reading order, not sorted by stage).
  const groupsOf = (s, first, last) => {
    const std = FI.content.sections.filter((x) => x.kind === 'book').map((x) => x.id);
    const got = E.orderedSections(s, FI.content).filter((x) => x.kind === 'book');
    const g = got.map((x) => (first.includes(x.stage) ? 0 : last.includes(x.stage) ? 2 : 1));
    expect(g).toEqual([...g].sort());
    for (const n of [0, 1, 2]) { const ids = got.filter((_, i) => g[i] === n).map((x) => x.id); expect(ids).toEqual(std.filter((id) => ids.includes(id))); }
    return [0, 1, 2].map((n) => g.filter((x) => x === n).length);
  };
  // How many books the given stages hold, so adding a book never means editing these counts (issue #60).
  const books = (...stages) => FI.content.sections.filter((x) => x.kind === 'book' && stages.includes(x.stage)).length;
  const all = () => FI.content.sections.filter((x) => x.kind === 'book').length;

  it('puts the picked topics first, in the standard order among themselves', () => {
    expect(groupsOf(say(null, ['startup']), [5], [])).toEqual([books(5), all() - books(5), 0]);
    expect(groupsOf(say(null, ['habits', 'index']), [2, 6], [])).toEqual([books(2, 6), all() - books(2, 6), 0]);
  });

  it('puts what the experience already covers last', () => {
    expect(E.orderedSections(say('new', []), FI.content)).toEqual(FI.content.sections);
    expect(groupsOf(say('saver', []), [], [1])).toEqual([0, all() - books(1), books(1)]);
    expect(groupsOf(say('investor', []), [], [1, 2])).toEqual([0, all() - books(1, 2), books(1, 2)]);
  });

  it('a picked topic stays first even when the experience covers it', () => {
    expect(groupsOf(say('investor', ['index']), [2], [1])).toEqual([books(2), all() - books(1, 2), books(1)]);
  });

  it('Continue follows the order once Basics is done', () => {
    const s = say(null, ['startup']);
    for (const id of FI.content.sections[0].runs) s.lit[id] = true;
    const first = E.orderedSections(s, FI.content)[1];
    expect(first.stage).toBe(5);
    expect(E.continueTarget(s, FI.content)).toEqual({ stationId: first.runs[0], sectionId: first.id });
  });
});

describe('What the player sees', () => {
  it('a new player gets the questions on the Path', () => {
    const out = html(E.initial());
    expect(out).toContain('Make the Path yours');
    expect(out).toContain('data-mine="name"');
    expect(out).toContain(q({ type: 'ONBOARD_LEVEL', value: 'new' }));
    expect(out).toContain(q({ type: 'ONBOARD_LIKE', value: 'startup' }));
    expect(out).toContain(q({ type: 'ONBOARD_DONE' }));
  });

  it('they go away for good once answered or skipped', () => {
    const s = R(E.initial(), { type: 'ONBOARD_DONE' });
    expect(s.onboard.done).toBe(true);
    expect(html(s)).not.toContain('Make the Path yours');
  });

  it('a player who already has progress is not asked', () => {
    expect(html({ ...E.initial(), xp: 50, lit: { s1: true }, farePassed: { s1: true } })).not.toContain('Make the Path yours');
  });

  it('the Profile says what the answers did and opens the questions again', () => {
    let s = R(say('investor', ['startup']), { type: 'OPEN_PROFILE' });
    let out = html(s);
    expect(out).toContain('First for you: Startups and ownership. What you already know comes last.');
    expect(out).toContain(q({ type: 'OPEN_ONBOARD' }));
    expect(out).not.toContain('Make the Path yours');
    s = R(s, { type: 'OPEN_ONBOARD' });
    out = html(s);
    expect(out).toContain('Make the Path yours');
    expect(out).toContain(`class="chip on" data-action="${q({ type: 'ONBOARD_LIKE', value: 'startup' })}"`);
    expect(html(R(s, { type: 'ONBOARD_DONE' }))).not.toContain('Make the Path yours');
  });

  it('the Path lists the Sections in the player’s order', () => {
    const out = html(say(null, ['habits']));
    const at = (id) => out.indexOf(`id="sec-${id}"`);
    expect(at('b23')).toBeGreaterThan(-1);
    expect(at('b23')).toBeLessThan(at('b01'));
    expect(out).toContain('First for you: Habits and focus.');
  });
});
