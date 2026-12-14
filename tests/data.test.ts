import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_SETTINGS,
  DataError,
  describeDataError,
  parseBookmarkList,
  parseHearthJson,
  parseSettings,
  serializeHearth,
} from '../src/data.ts';
import { loadData, saveData, STORAGE_KEY, UNREADABLE_KEY } from '../src/storage.ts';

function memoryStorage(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial));
  return {
    values,
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
  };
}

test('parses and cleans valid bookmarks', () => {
  const [bookmark] = parseBookmarkList([{
    title: '  GitHub ',
    url: 'github.com',
    section: ' Dev ',
    bangs: [{ trigger: '!GH', query: 'https://github.com/search?q=%s' }, { trigger: 'ghi' }],
    note: '  code  ',
    tags: ['code', ' Code ', '', 'git'],
  }]);
  assert.deepEqual(bookmark, {
    title: 'GitHub',
    url: 'https://github.com/',
    section: 'Dev',
    bangs: [{ trigger: 'gh', query: 'https://github.com/search?q=%s' }, { trigger: 'ghi' }],
    note: 'code',
    tags: ['code', 'git'],
  });
});

test('drops empty optional fields', () => {
  const [bookmark] = parseBookmarkList([{ title: 'A', url: 'https://a.com', section: 'S', bangs: [], note: ' ', tags: [] }]);
  assert.deepEqual(bookmark, { title: 'A', url: 'https://a.com/', section: 'S' });
});

test('rejects invalid bookmarks with a readable message', () => {
  const cases: Array<[unknown, RegExp]> = [
    [{}, /Bookmarks must be a list/],
    [[1], /Bookmark 1 must be an object/],
    [[{ title: 'A', url: 'https://a.com', section: 'S', tier: 'S' }], /Bookmark 1 \(“A”\) has an unsupported field “tier”/],
    [[{ title: 'A', url: 'https://a.com' }], /needs a “section”/],
    [[{ title: 'A', url: 'javascript:alert(1)', section: 'S' }], /invalid url/],
    [[{ title: 'A', url: 'https://a.com', section: 'S' }, { title: 'B', url: 'https://A.com/', section: 'S' }], /same url as Bookmark 1/],
    [[{ title: 'A', url: 'https://a.com', section: 'S', bangs: [{ trigger: 'a b' }] }], /bang 1 needs a trigger/],
    [[{ title: 'A', url: 'https://a.com', section: 'S', bangs: [{ alias: 'a' }] }], /unsupported field “alias”/],
    [[{ title: 'A', url: 'https://a.com', section: 'S', bangs: [{ trigger: 'a', query: 'https://a.com' }] }], /containing %s/],
    [[
      { title: 'A', url: 'https://a.com', section: 'S', bangs: [{ trigger: 'x' }] },
      { title: 'B', url: 'https://b.com', section: 'S', bangs: [{ trigger: 'X' }] },
    ], /!x is already used by Bookmark 1 \(“A”\)/],
    [[{ title: 'A', url: 'https://a.com', section: 'S', tags: [1] }], /“tags” must be a list of text/],
    [[{ title: 'A', url: 'https://a.com', section: 'S', note: 5 }], /“note” must be text/],
  ];
  for (const [input, pattern] of cases) {
    assert.throws(() => parseBookmarkList(input), (error: unknown) => error instanceof DataError && pattern.test(error.message));
  }
});

test('parses settings with defaults and validation', () => {
  assert.deepEqual(parseSettings(undefined), DEFAULT_SETTINGS);
  assert.deepEqual(parseSettings({}), DEFAULT_SETTINGS);
  assert.deepEqual(
    parseSettings({
      engine: 'kagi',
      disabledBangs: ['!G', 'g', 'bad trigger'],
      customBangs: [{ trigger: 'Docs', label: ' Docs ', query: 'docs.example.com/?q=%s' }],
    }),
    {
      engine: 'kagi',
      columns: 3,
      disabledBangs: ['g'],
      customBangs: [{ trigger: 'docs', label: 'Docs', query: 'https://docs.example.com/?q=%s' }],
    },
  );
  assert.equal(parseSettings({ columns: 5 }).columns, 5);
  assert.throws(() => parseSettings({ columns: 9 }), /“columns” must be one of/);
  assert.throws(() => parseSettings({ engine: 'bing' }), /Unknown search engine “bing”/);
  assert.throws(() => parseSettings({ customBangs: [{ trigger: 'd', label: 'D', query: 'https://d.com' }] }), /containing %s/);
  assert.throws(() => parseSettings({ customBangs: [
    { trigger: 'd', label: 'D', query: 'https://d.com/?q=%s' },
    { trigger: 'D', label: 'E', query: 'https://e.com/?q=%s' },
  ] }), /listed twice/);
});

test('round-trips a hearth file and accepts a bare bookmark list', () => {
  const data = {
    bookmarks: parseBookmarkList([{ title: 'A', url: 'https://a.com', section: 'S', tags: ['t'] }]),
    settings: { ...DEFAULT_SETTINGS, engine: 'brave' as const },
  };
  assert.deepEqual(parseHearthJson(serializeHearth(data)), data);
  assert.deepEqual(parseHearthJson('﻿[]'), { bookmarks: [], settings: DEFAULT_SETTINGS });
  assert.throws(() => parseHearthJson('{"kind":"other"}'), /not a Hearth file/);
});

test('describes parse failures in one sentence', () => {
  let syntax: unknown;
  try {
    parseHearthJson('{');
  } catch (error) {
    syntax = error;
  }
  assert.match(describeDataError(syntax), /not valid JSON/);
  assert.equal(describeDataError(new DataError('Specific problem.')), 'Specific problem.');
  assert.match(describeDataError(new Error('x')), /could not be read/);
});

test('loads, saves, and keeps unreadable data instead of wiping it', () => {
  const empty = memoryStorage();
  assert.deepEqual(loadData(empty), { data: { bookmarks: [], settings: DEFAULT_SETTINGS } });

  const storage = memoryStorage();
  const data = { bookmarks: parseBookmarkList([{ title: 'A', url: 'https://a.com', section: 'S' }]), settings: DEFAULT_SETTINGS };
  assert.equal(saveData(storage, data), null);
  assert.deepEqual(loadData(storage).data, data);

  const corrupt = memoryStorage({ [STORAGE_KEY]: '[{"title":' });
  const result = loadData(corrupt);
  assert.deepEqual(result.unreadable, { kept: true, reason: 'The file is not valid JSON. Check that it is a Hearth export.' });
  assert.equal(result.data.bookmarks.length, 0);
  assert.equal(corrupt.values.get(UNREADABLE_KEY), '[{"title":');
  assert.equal(corrupt.values.get(STORAGE_KEY), '[{"title":', 'original is left in place until the next save');
});

test('survives blocked or full storage', () => {
  const blocked = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } };
  assert.deepEqual(loadData(blocked).data.bookmarks, []);
  assert.match(saveData(blocked, { bookmarks: [], settings: DEFAULT_SETTINGS }) ?? '', /Couldn’t save/);

  const readOnly = { getItem: () => 'not json', setItem: () => { throw new Error('full'); } };
  assert.equal(loadData(readOnly).unreadable?.kept, false);
});
