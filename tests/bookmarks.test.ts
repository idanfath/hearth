import assert from 'node:assert/strict';
import test from 'node:test';
import {
  bookmarkSubtitle,
  deleteBookmark,
  deleteSection,
  draftFromBookmark,
  groupBySection,
  insertIntoSection,
  listSections,
  moveBookmark,
  moveSection,
  moveToSection,
  renameSection,
  saveBookmark,
  searchBookmarks,
  type BookmarkDraft,
} from '../src/bookmarks.ts';
import type { Bookmark } from '../src/data.ts';

const github: Bookmark = { title: 'GitHub', url: 'https://github.com/', section: 'Dev', bangs: [{ trigger: 'gh', query: 'https://github.com/search?q=%s' }], tags: ['code'] };
const mdn: Bookmark = { title: 'MDN Web Docs', url: 'https://developer.mozilla.org/', section: 'Dev', note: 'Reference for HTML and CSS' };
const news: Bookmark = { title: 'Hacker News', url: 'https://news.ycombinator.com/', section: 'Reading' };
const figma: Bookmark = { title: 'Figma', url: 'https://figma.com/', section: 'Design' };
const all = [github, mdn, news, figma];

function draft(overrides: Partial<BookmarkDraft> = {}): BookmarkDraft {
  return { title: 'Linear', url: 'linear.app', section: 'Dev', bangs: [], note: '', tags: '', ...overrides };
}

test('lists and groups sections in first-seen order', () => {
  assert.deepEqual(listSections(all), ['Dev', 'Reading', 'Design']);
  assert.deepEqual(groupBySection([github, news, mdn]), [['Dev', [github, mdn]], ['Reading', [news]]]);
});

test('adds a bookmark at the end of its section', () => {
  const result = saveBookmark(all, draft({ tags: 'work, , Work, issues', note: ' tracker ', bangs: [{ trigger: '!LIN', query: '' }, { trigger: '', query: '' }] }), null);
  assert.ok(result.ok);
  assert.deepEqual(result.bookmarks.map((b) => b.title), ['GitHub', 'MDN Web Docs', 'Linear', 'Hacker News', 'Figma']);
  assert.deepEqual(result.bookmarks[2], {
    title: 'Linear',
    url: 'https://linear.app/',
    section: 'Dev',
    bangs: [{ trigger: 'lin' }],
    note: 'tracker',
    tags: ['work', 'issues'],
  });
});

test('reuses an existing section spelling and appends new sections', () => {
  const sameSection = saveBookmark(all, draft({ section: 'dev' }), null);
  assert.ok(sameSection.ok);
  assert.equal(sameSection.bookmarks[2].section, 'Dev');
  const newSection = saveBookmark(all, draft({ section: 'Work' }), null);
  assert.ok(newSection.ok);
  assert.equal(newSection.bookmarks.at(-1)?.section, 'Work');
});

test('edits in place, and moves to the end of a new section', () => {
  const inPlace = saveBookmark(all, { ...draftFromBookmark(mdn, ''), title: 'MDN' }, mdn);
  assert.ok(inPlace.ok);
  assert.deepEqual(inPlace.bookmarks.map((b) => b.title), ['GitHub', 'MDN', 'Hacker News', 'Figma']);

  const moved = saveBookmark(all, { ...draftFromBookmark(github, ''), section: 'Reading' }, github);
  assert.ok(moved.ok);
  assert.deepEqual(moved.bookmarks.map((b) => b.title), ['MDN Web Docs', 'Hacker News', 'GitHub', 'Figma']);
});

test('keeps its own url and bangs when editing', () => {
  const result = saveBookmark(all, draftFromBookmark(github, ''), github);
  assert.ok(result.ok);
  assert.deepEqual(result.bookmarks[0], github);
});

test('rejects invalid drafts with actionable messages', () => {
  const cases: Array<[Partial<BookmarkDraft>, RegExp]> = [
    [{ title: ' ' }, /Add a title/],
    [{ url: 'not a url' }, /Enter a web address/],
    [{ section: '' }, /Choose or type a section/],
    [{ section: 'all' }, /“All” is reserved/],
    [{ url: 'https://GitHub.com' }, /“GitHub” already uses this address/],
    [{ bangs: [{ trigger: '', query: 'https://x.com/?q=%s' }] }, /Add a trigger/],
    [{ bangs: [{ trigger: 'a b', query: '' }] }, /isn’t a valid trigger/],
    [{ bangs: [{ trigger: 'x', query: '' }, { trigger: '!X', query: '' }] }, /!x is listed twice/],
    [{ bangs: [{ trigger: 'gh', query: '' }] }, /!gh is already used by “GitHub”/],
    [{ bangs: [{ trigger: 'x', query: 'https://x.com/search' }] }, /must contain %s/],
  ];
  for (const [overrides, pattern] of cases) {
    const result = saveBookmark(all, draft(overrides), null);
    assert.equal(result.ok, false);
    if (!result.ok) assert.match(result.error, pattern);
  }
});

test('inserts, deletes bookmarks and sections', () => {
  assert.deepEqual(insertIntoSection([github, news], mdn), [github, mdn, news]);
  assert.deepEqual(deleteBookmark(all, mdn), [github, news, figma]);
  assert.deepEqual(deleteSection(all, 'Dev'), [news, figma]);
});

test('renames sections, merging into an existing one', () => {
  const renamed = renameSection(all, 'Reading', 'Later');
  assert.ok(renamed.ok);
  assert.equal(renamed.section, 'Later');
  assert.deepEqual(listSections(renamed.bookmarks), ['Dev', 'Later', 'Design']);

  const merged = renameSection(all, 'Design', 'dev');
  assert.ok(merged.ok);
  assert.equal(merged.section, 'Dev');
  assert.deepEqual(merged.bookmarks.map((b) => b.title), ['GitHub', 'MDN Web Docs', 'Figma', 'Hacker News']);

  assert.equal(renameSection(all, 'Dev', ' ').ok, false);
  assert.equal(renameSection(all, 'Dev', 'ALL').ok, false);
});

test('uses the note as subtitle, else the bare domain', () => {
  assert.equal(bookmarkSubtitle(mdn), 'Reference for HTML and CSS');
  assert.equal(bookmarkSubtitle({ ...news, url: 'https://www.example.com/x' }), 'example.com');
});

test('searches every word across fields, ranking titles and triggers first', () => {
  assert.deepEqual(searchBookmarks(all, ''), []);
  assert.deepEqual(searchBookmarks(all, 'gh'), [github]);
  assert.deepEqual(searchBookmarks(all, '!gh'), [github]);
  assert.deepEqual(searchBookmarks(all, 'docs'), [mdn]);
  assert.deepEqual(searchBookmarks(all, 'web docs'), [mdn]);
  assert.deepEqual(searchBookmarks(all, 'css'), [mdn], 'matches notes');
  assert.deepEqual(searchBookmarks(all, 'code'), [github], 'matches tags');
  assert.deepEqual(searchBookmarks(all, 'reading'), [news], 'matches section');
  assert.deepEqual(searchBookmarks(all, 'ycombinator'), [news], 'matches host');
  assert.deepEqual(searchBookmarks(all, 'dev'), [github, mdn], 'ties keep list order');
  assert.deepEqual(searchBookmarks(all, 'news hacker'), [news]);
  assert.deepEqual(searchBookmarks(all, 'figma zebra'), []);
  // Title prefix beats a note match.
  const notes: Bookmark = { title: 'Notes', url: 'https://notes.example/', section: 'X' };
  const other: Bookmark = { title: 'Other', url: 'https://other.example/', section: 'X', note: 'my notes app' };
  assert.deepEqual(searchBookmarks([other, notes], 'notes'), [notes, other]);
});

test('moves a bookmark before or after another, adopting its section', () => {
  assert.deepEqual(moveBookmark(all, figma, github, 'before'), [{ ...figma, section: 'Dev' }, github, mdn, news]);
  assert.deepEqual(moveBookmark(all, github, mdn, 'after'), [mdn, github, news, figma]);
  assert.deepEqual(moveBookmark(all, mdn, news, 'before')!.map((b) => [b.title, b.section]), [
    ['GitHub', 'Dev'], ['MDN Web Docs', 'Reading'], ['Hacker News', 'Reading'], ['Figma', 'Design'],
  ]);
  // No-ops return the same array.
  assert.equal(moveBookmark(all, github, github, 'after'), null);
  assert.equal(moveBookmark(all, github, mdn, 'before'), null);
  assert.equal(moveBookmark(all, mdn, github, 'after'), null);
});

test('moves a bookmark to the end of a section', () => {
  assert.deepEqual(moveToSection(all, github, 'Reading')!.map((b) => b.title), ['MDN Web Docs', 'Hacker News', 'GitHub', 'Figma']);
  assert.equal(moveToSection(all, github, 'Dev'), null);
});

test('moves whole sections', () => {
  assert.deepEqual(listSections(moveSection(all, 'Design', 'Dev', 'before')!), ['Design', 'Dev', 'Reading']);
  assert.deepEqual(listSections(moveSection(all, 'Dev', 'Design', 'after')!), ['Reading', 'Design', 'Dev']);
  assert.deepEqual(moveSection(all, 'Dev', 'Reading', 'after')!.map((b) => b.title), ['Hacker News', 'GitHub', 'MDN Web Docs', 'Figma']);
  assert.equal(moveSection(all, 'Dev', 'Dev', 'after'), null);
  assert.equal(moveSection(all, 'Nope', 'Dev', 'after'), null);
  assert.equal(moveSection(all, 'Dev', 'Reading', 'before'), null);
});
