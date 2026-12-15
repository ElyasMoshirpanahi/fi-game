import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadModules } from './load.mjs';
import { ADDED_BOOKS } from './helpers.mjs';

// Issue #61: Good to Great (b30, Business) and Blue Ocean Strategy (b31, Startup) are added books with no placing rule:
// they follow the standard order after the ten Reading Order books.
const here = path.dirname(fileURLToPath(import.meta.url));
const FI = loadModules(['content', 'engine', 'store']);
const { content, engine: E } = FI;
const bookIds = (secs) => secs.filter((x) => x.kind === 'book').map((x) => x.bookId);
const say = (level, likes) => ({ ...E.initial(), onboard: { done: true, level, likes } });
const book = (id) => JSON.parse(fs.readFileSync(path.join(here, '..', 'content', 'books', 'v3', `${id}.json`), 'utf8'));
const NEW = { b30: { stage: 3, topic: 'business', title: 'Good to Great', author: 'Jim Collins' }, b31: { stage: 5, topic: 'startup', title: 'Blue Ocean Strategy', author: 'Mauborgne' } };

describe('Good to Great and Blue Ocean Strategy on the Path', () => {
  it('both are owner-approved additions with no placing rule', () => {
    for (const id of Object.keys(NEW)) {
      expect(ADDED_BOOKS, id).toContain(id);
      expect(Object.prototype.hasOwnProperty.call(content.placeAfter, id), id).toBe(false);
    }
  });

  it('on the standard Path both come after all ten Reading Order books', () => {
    const ids = bookIds(content.sections);
    const lastCurated = Math.max(...content.readingOrder.map((id) => ids.indexOf(id)));
    for (const id of Object.keys(NEW)) expect(ids.indexOf(id), id).toBeGreaterThan(lastCurated);
  });

  for (const [id, b] of Object.entries(NEW)) {
    it(`${id} is stage ${b.stage}, one Circle of four Lessons, not a must-read`, () => {
      const sec = content.sectionOf(id);
      expect(sec.stage).toBe(b.stage);
      expect(sec.tier).toBe('low');
      expect(sec.must).toBe(false);
      expect(sec.runs.length).toBe(4);
      const v3 = book(id);
      expect(v3.complexity).toBe(3);
      expect(v3.circles).toHaveLength(1);
    });

    it(`with ${b.topic} picked in onboarding, ${id} is in the first group`, () => {
      const books = E.orderedSections(say('new', [b.topic]), content).filter((x) => x.kind === 'book');
      const firstOther = books.findIndex((x) => x.stage !== b.stage);
      const at = books.findIndex((x) => x.bookId === id);
      expect(at).toBeGreaterThanOrEqual(0);
      expect(at).toBeLessThan(firstOther);
    });

    it(`the Path search finds ${id} by title and by author`, () => {
      for (const q of [b.title, b.author]) {
        expect(content.search(q).some((r) => r.kind === 'section' && r.sectionId === `sec-${id}`), q).toBe(true);
      }
    });
  }
});

describe('Blue Ocean Strategy does not repeat Zero to One', () => {
  const norm = (x) => String(x).toLowerCase().replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim();
  const checks = (b) => b.circles.flatMap((c) => c.lessons.flatMap((l) => l.items.filter((i) => i.kind === 'check')));
  const right = (k) => (k.type === 'tf' ? null : Array.isArray(k.options) && typeof k.answer === 'number' ? norm(k.options[k.answer].en) : null);

  it('no Check of b31 has the prompt or the correct option of a Check of b19', () => {
    const b19 = checks(book('b19'));
    const prompts = new Set(b19.map((k) => norm(k.prompt.en)));
    const answers = new Set(b19.map(right).filter(Boolean));
    for (const k of checks(book('b31'))) {
      expect(prompts.has(norm(k.prompt.en)), k.id).toBe(false);
      const a = right(k);
      if (a) expect(answers.has(a), k.id).toBe(false);
    }
  });

  it('no Check of b31 shares most of its words with a Check of b19', () => {
    const words = (k) => new Set(norm(k.prompt.en).split(' ').filter((w) => w.length > 3));
    const jaccard = (x, y) => { const both = [...x].filter((w) => y.has(w)).length; return both / (x.size + y.size - both || 1); };
    const b19 = checks(book('b19')).map(words);
    for (const k of checks(book('b31'))) {
      const w = words(k);
      for (const other of b19) expect(jaccard(w, other), k.id).toBeLessThan(0.5);
    }
  });
});

describe('A save made before b30 and b31 were added', () => {
  const old = fs.readFileSync(path.join(here, 'fixtures', 'save-before-b29.json'), 'utf8');

  it('loads with its lit Sections unchanged, and the new books start unplayed', () => {
    const before = JSON.parse(old);
    const s = E.reduce(E.initial(), { type: 'HYDRATE', value: JSON.parse(old) }, content);
    expect(s.lit).toEqual(before.lit);
    expect(s.coins).toBe(before.coins);
    expect(s.xp).toBe(before.xp);
    for (const id of Object.keys(NEW)) expect(content.sectionOf(id).runs.some((r) => s.lit[r]), id).toBe(false);
  });
});
