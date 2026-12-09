import assert from 'node:assert/strict';
import test from 'node:test';
import { BOOKMARK_DRAG, isExternalLinkDrag, readDroppedTitle, readDroppedUrl } from '../src/drop.ts';

const transfer = (data: Record<string, string>) => ({ getData: (type: string) => data[type] ?? '' });

test('reads the first usable address from a drop', () => {
  assert.equal(readDroppedUrl(transfer({ 'text/uri-list': '# comment\nhttps://example.com/a\n' })), 'https://example.com/a');
  assert.equal(readDroppedUrl(transfer({ 'text/plain': 'example.com' })), 'https://example.com/');
  assert.equal(readDroppedUrl(transfer({ 'text/plain': 'just some words' })), '');
});

test('falls back to the hostname for a title', () => {
  assert.equal(readDroppedTitle(transfer({}), 'https://www.example.com/a'), 'example.com');
});

test('ignores drags that started inside Hearth', () => {
  assert.equal(isExternalLinkDrag(['text/uri-list']), true);
  assert.equal(isExternalLinkDrag([BOOKMARK_DRAG, 'text/uri-list']), false);
  assert.equal(isExternalLinkDrag(['Files']), false);
});
