import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadModules } from './load.mjs';
import { fakeStorage, ADDED_BOOKS, SOURCE_BOOKS } from './helpers.mjs';

// Issue #60: books the owner adds after the 28 of the source roadmap. The ten-book Reading Order never changes;
// a separate rule places an added book right after a named one.
const here = path.dirname(fileURLToPath(import.meta.url));
const FI = loadModules(['content', 'engine', 'store']);
const { content, engine: E, store } = FI;
const bookIds = (secs) => secs.filter((x) => x.kind === 'book').map((x) => x.bookId);
const say = (level, likes) => ({ ...E.initial(), onboard: { done: true, level, likes } });

describe('Added books', () => {
  it('every book beyond the source 28 is an owner-approved addition, and every addition is on the Path', () => {
    const ids = bookIds(content.sections);
    expect(ids).toHaveLength(SOURCE_BOOKS + ADDED_BOOKS.length);
    for (const id of ADDED_BOOKS) expect(ids, id).toContain(id);
    const source = ids.filter((id) => !ADDED_BOOKS.includes(id));
    expect(source).toHaveLength(SOURCE_BOOKS);
    for (const id of source) expect(Number(id.slice(1)), id).toBeLessThanOrEqual(SOURCE_BOOKS);
  });

  it('no player text pins the number of books', () => {
    expect(content.ui.en.shelfInTools).not.toMatch(/\b28\b/);
    expect(content.ui.fa.shelfInTools).not.toContain('۲۸');
  });

  it('the Reading Order is still the same ten books', () => {
    expect(content.readingOrder).toEqual(['b01', 'b23', 'b02', 'b17', 'b07', 'b15', 'b16', 'b10', 'b24', 'b06']);
  });

  it('on the standard Path b29 comes right after b16 (The Mom Test)', () => {
    expect(content.placeAfter).toEqual(expect.objectContaining({ b29: 'b16' }));
    const ids = bookIds(content.sections);
    expect(ids.indexOf('b29')).toBe(ids.indexOf('b16') + 1);
    expect(ids.slice(0, 10).filter((id) => id !== 'b29')).toEqual(content.readingOrder.slice(0, 9));
  });

  it('a placed book follows its anchor; the other books keep their order', () => {
    const order = content.placeBooks(['a', 'b', 'c', 'x', 'y'], { x: 'a', y: 'x' });
    expect(order).toEqual(['a', 'x', 'y', 'b', 'c']);
    expect(content.placeBooks(['a', 'b', 'x'], { x: 'missing' })).toEqual(['a', 'b', 'x']);
  });

  it('with Startup picked in onboarding, b29 is in the first group', () => {
    const books = E.orderedSections(say('new', ['startup']), content).filter((x) => x.kind === 'book');
    const firstOther = books.findIndex((x) => x.stage !== 5);
    const at = books.findIndex((x) => x.bookId === 'b29');
    expect(at).toBeGreaterThanOrEqual(0);
    expect(at).toBeLessThan(firstOther);
    expect(books[at - 1].bookId).toBe('b16');
  });
});

describe('A save made before b29 was added', () => {
  // Written by the code of origin/main at ccb3339 (before issue #60): Basics s1 and s2, all of The Mom Test,
  // the first Circle of The Psychology of Money, one Heart lost, a run inside b01c2l1.
  const old = fs.readFileSync(path.join(here, 'fixtures', 'save-before-b29.json'), 'utf8');

  it('loads with its progress, Hearts, Coins and lit Sections unchanged', () => {
    const storage = fakeStorage();
    storage.setItem('fi-roadmap-v1', old);
    const before = JSON.parse(old);
    const loaded = store.load(storage);
    // As the app does (ADR-0010): the book of a saved run is loaded before HYDRATE.
    content.registerBook(JSON.parse(fs.readFileSync(path.join(here, '..', 'content', 'books', 'v3', 'b01.json'), 'utf8')));
    const s = E.reduce(E.initial(), { type: 'HYDRATE', value: loaded }, content);
    expect(s.lit).toEqual(before.lit);
    expect(s.lit['sec-b16']).toBe(true);
    expect(s.farePassed).toEqual(before.farePassed);
    expect(s.coins).toBe(before.coins);
    expect(s.hearts.n).toBe(before.hearts.n);
    expect(s.xp).toBe(before.xp);
    expect(s.streak).toEqual(before.streak);
    expect(s.machine).toEqual(before.machine);
    expect(s.run).toEqual(expect.objectContaining(before.run)); // the run inside b01c2l1 is restored where it was
    for (const key of ['awarded', 'rings', 'lastSection', 'pathChests', 'deck', 'shelf', 'mine', 'onboard']) expect(s[key], key).toEqual(before[key]);
  });

  it('b29 starts unplayed and The Mom Test stays complete on the Path', () => {
    const s = E.reduce(E.initial(), { type: 'HYDRATE', value: JSON.parse(old) }, content);
    const b29 = content.sectionOf('b29');
    expect(b29.runs.length).toBe(6);
    expect(b29.tier).toBe('mid'); // the owner set mid: 2 Circles of 3 Lessons
    expect(b29.must).toBe(false);
    expect(b29.runs.some((id) => s.lit[id])).toBe(false);
    expect(content.sectionOf('b16').runs.every((id) => s.lit[id])).toBe(true);
  });
});

describe('b29 in the Library, search and offline download', () => {
  globalThis.document = { documentElement: { lang: '', dir: '' } };
  globalThis.CSS = { escape: (x) => x };
  const R = loadModules(['content', 'engine', 'store', 'render']);
  const node = { innerHTML: '', querySelector: () => null };
  const html = (s) => { R.render.render(node, s, R.content); return node.innerHTML; };
  const shelf = (s) => { const h = html(s); const at = h.indexOf('<ul class="books">'); return at < 0 ? '' : h.slice(at, h.indexOf('</ul>', at)); };
  const total = SOURCE_BOOKS + ADDED_BOOKS.length;

  it('the offline count includes every book', () => {
    R.render.setOffline({ supported: true, ready: 3, downloading: null, failed: 0 });
    const h = html(R.engine.reduce(R.engine.initial(), { type: 'OPEN_PROFILE' }, R.content));
    expect(h).toContain(`Available offline: 3/${total} books`);
  });

  it('the Library lists b29 under the Startup filter and its search finds it', () => {
    const tools = R.engine.reduce(R.engine.initial(), { type: 'OPEN_TOOLS', value: 's6' }, R.content);
    R.render.handleUi({ type: 'UI_STAGE', value: '5' });
    expect(shelf(tools)).toContain('The 1-Page Marketing Plan');
    R.render.handleUi({ type: 'UI_STAGE', value: '1' });
    expect(shelf(tools)).toContain('The Psychology of Money');
    expect(shelf(tools)).not.toContain('The 1-Page Marketing Plan');
    R.render.handleUi({ type: 'UI_STAGE', value: 'all' });
    R.render.handleUi({ type: 'UI_SEARCH', value: 'marketing' });
    expect(shelf(tools)).toContain('The 1-Page Marketing Plan');
    R.render.handleUi({ type: 'UI_SEARCH', value: '' });
  });

  it('the Path search finds b29 by title and by author', () => {
    for (const q of ['1-Page Marketing', 'Allan Dib']) {
      expect(R.content.search(q).some((r) => r.kind === 'section' && r.sectionId === 'sec-b29'), q).toBe(true);
    }
  });
});
