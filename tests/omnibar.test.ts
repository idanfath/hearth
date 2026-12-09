import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_SETTINGS, type Bookmark, type Settings } from '../src/data.ts';
import { collectBangs, resolveInput } from '../src/omnibar.ts';

const github: Bookmark = { title: 'GitHub', url: 'https://github.com/', section: 'Dev', bangs: [{ trigger: 'gh', query: 'https://github.com/search?q=%s' }] };
const notes: Bookmark = { title: 'Notes', url: 'http://localhost:3000/', section: 'Dev', bangs: [{ trigger: 'n' }] };
const bookmarks = [github, notes];
const settings: Settings = {
  ...DEFAULT_SETTINGS,
  customBangs: [{ trigger: 'docs', label: 'Docs', query: 'https://docs.example.com/?q=%s' }],
};

test('returns nothing for empty input', () => {
  assert.deepEqual(resolveInput('   ', bookmarks, settings), []);
});

test('searches with a bang', () => {
  const [bookmarkBang] = resolveInput('!gh preact hooks', bookmarks, settings);
  assert.equal(bookmarkBang.url, 'https://github.com/search?q=preact%20hooks');
  assert.equal(bookmarkBang.detail, 'Search GitHub');
  assert.equal(bookmarkBang.bookmark, github);

  assert.equal(resolveInput('!docs api', bookmarks, settings)[0].url, 'https://docs.example.com/?q=api');
  assert.equal(resolveInput('!W Ada Lovelace', bookmarks, settings)[0].url, 'https://en.wikipedia.org/w/index.php?search=Ada%20Lovelace');
});

test('falls back to web search when a bang cannot search', () => {
  const [result] = resolveInput('!n todo list', bookmarks, settings);
  assert.equal(result.kind, 'web');
  assert.equal(result.url, 'https://duckduckgo.com/?q=todo%20list');

  const [unknown] = resolveInput('!zzz cats', bookmarks, settings);
  assert.equal(unknown.kind, 'web');
  assert.equal(unknown.url, 'https://duckduckgo.com/?q=cats');
});

test('lists matching bangs for a bare trigger, exact match first', () => {
  const results = resolveInput('!g', bookmarks, settings);
  assert.equal(results[0].title, '!g');
  assert.equal(results[0].url, 'https://www.google.com/');
  assert.ok(results.some((r) => r.title === '!gh' && r.url === 'https://github.com/' && r.completion === '!gh '));

  const [jump] = resolveInput('!n', bookmarks, settings);
  assert.equal(jump.url, 'http://localhost:3000/');
  assert.equal(jump.bookmark, notes);
});

test('bookmark bangs override custom and built-in bangs; disabled built-ins disappear', () => {
  const triggers = collectBangs(bookmarks, settings);
  assert.equal(triggers.find((b) => b.trigger === 'gh')?.bookmark, github);
  assert.equal(triggers.filter((b) => b.trigger === 'gh').length, 1);

  const disabled = { ...settings, disabledBangs: ['w'] };
  assert.equal(collectBangs(bookmarks, disabled).some((b) => b.trigger === 'w'), false);
  assert.equal(resolveInput('!w cats', bookmarks, disabled)[0].kind, 'web');
});

test('opens addresses directly, with matching bookmarks after', () => {
  const [direct] = resolveInput('github.com', bookmarks, settings);
  assert.equal(direct.kind, 'url');
  assert.equal(direct.url, 'https://github.com/');
  assert.equal(resolveInput('localhost:5173', bookmarks, settings)[0].url, 'http://localhost:5173/');
});

test('lists bookmark matches first, then a web search', () => {
  const results = resolveInput('git', bookmarks, settings);
  assert.deepEqual(results.map((r) => r.kind), ['bookmark', 'web']);
  assert.equal(results[0].bookmark, github);
  assert.equal(results[1].url, 'https://duckduckgo.com/?q=git');

  const kagi = resolveInput('weather jakarta', bookmarks, { ...settings, engine: 'kagi' });
  assert.deepEqual(kagi.map((r) => r.kind), ['web']);
  assert.equal(kagi[0].url, 'https://kagi.com/search?q=weather%20jakarta');
  assert.equal(kagi[0].detail, 'Search Kagi');
});
