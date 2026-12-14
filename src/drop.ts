import { normalizeUrl, safeHostname } from './url.ts';

/** Marks drags that started on a Hearth tile or section tab. */
export const BOOKMARK_DRAG = 'application/x-hearth-bookmark';
export const SECTION_DRAG = 'application/x-hearth-section';

type Transfer = Pick<DataTransfer, 'getData'>;

/** True when a drag carries a link from outside Hearth. */
export function isExternalLinkDrag(types: readonly string[]): boolean {
  if (types.includes(BOOKMARK_DRAG) || types.includes(SECTION_DRAG)) return false;
  return types.includes('text/uri-list') || types.includes('text/plain');
}

export type DropKind = 'link' | 'file';

/**
 * What an outside drag carries, or null for Hearth's own drags. Images dragged
 * from a page list a file and an address; they count as links.
 */
export function externalDragKind(types: readonly string[]): DropKind | null {
  if (types.includes('Files') && !types.includes('text/uri-list')) return 'file';
  return isExternalLinkDrag(types) ? 'link' : null;
}

/** The first JSON file in a drop. */
export function findBackupFile<T extends Pick<File, 'name' | 'type'>>(files: Iterable<T>): T | undefined {
  return [...files].find((file) => file.type === 'application/json' || /\.json$/i.test(file.name));
}

export const NOT_A_BACKUP = 'That isn’t a JSON file. Drop a hearth.json backup to import it.';

/** The first usable web address in a drop, or ''. */
export function readDroppedUrl(transfer: Transfer): string {
  const lines = [...transfer.getData('text/uri-list').split('\n'), ...transfer.getData('text/plain').split('\n')];
  for (const line of lines) {
    const value = line.trim();
    if (!value || value.startsWith('#')) continue;
    const url = normalizeUrl(value);
    if (url) return url;
  }
  return '';
}

/** The dragged link's text when the browser provides it, else the hostname. */
export function readDroppedTitle(transfer: Transfer, url: string): string {
  const html = transfer.getData('text/html');
  if (html && typeof DOMParser !== 'undefined') {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const anchors = [...doc.querySelectorAll('a')];
    const anchor = anchors.find((a) => normalizeUrl(a.getAttribute('href') ?? '') === url) ?? anchors[0];
    const text = (anchor?.textContent ?? '').replace(/\s+/g, ' ').trim();
    if (text && normalizeUrl(text) !== url) return text.slice(0, 120);
  }
  return safeHostname(url).replace(/^www\./, '');
}
