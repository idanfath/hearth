import { normalizeTags, type Bang, type Bookmark } from './data.ts';
import { normalizeSearchUrl, normalizeTrigger, normalizeUrl, safeHostname, urlIdentity } from './url.ts';

export const ALL_SECTIONS = 'All';

/** Section names in first-seen order. */
export function listSections(bookmarks: readonly Bookmark[]): string[] {
  return [...new Set(bookmarks.map((bookmark) => bookmark.section))];
}

/** Bookmarks grouped by section, in section order, keeping order inside each section. */
export function groupBySection(bookmarks: readonly Bookmark[]): Array<[string, Bookmark[]]> {
  const groups = new Map<string, Bookmark[]>();
  for (const bookmark of bookmarks) {
    const group = groups.get(bookmark.section);
    if (group) group.push(bookmark);
    else groups.set(bookmark.section, [bookmark]);
  }
  return [...groups];
}

/** Draft as typed in the editor; strings are raw input. */
export interface BookmarkDraft {
  title: string;
  url: string;
  section: string;
  bangs: Array<{ trigger: string; query: string }>;
  note: string;
  tags: string;
}

export function draftFromBookmark(bookmark: Bookmark | null, section: string): BookmarkDraft {
  return {
    title: bookmark?.title ?? '',
    url: bookmark?.url ?? '',
    section: bookmark?.section ?? section,
    bangs: (bookmark?.bangs ?? []).map((bang) => ({ trigger: bang.trigger, query: bang.query ?? '' })),
    note: bookmark?.note ?? '',
    tags: (bookmark?.tags ?? []).join(', '),
  };
}

export type SaveResult = { ok: true; bookmarks: Bookmark[] } | { ok: false; error: string };

/**
 * Validates a draft and saves it. `original` is the bookmark being edited (by reference),
 * or null to add. A bookmark that changes section moves to the end of its new section.
 */
export function saveBookmark(
  bookmarks: readonly Bookmark[],
  draft: BookmarkDraft,
  original: Bookmark | null,
): SaveResult {
  const title = draft.title.trim();
  if (!title) return { ok: false, error: 'Add a title.' };

  const url = normalizeUrl(draft.url);
  if (!url) return { ok: false, error: 'Enter a web address, like example.com or https://example.com.' };

  const rawSection = draft.section.trim();
  if (!rawSection) return { ok: false, error: 'Choose or type a section.' };
  if (rawSection.toLocaleLowerCase() === ALL_SECTIONS.toLocaleLowerCase()) {
    return { ok: false, error: '“All” is reserved. Pick another section name.' };
  }
  // Reuse an existing section's exact spelling when only the case differs.
  const section = listSections(bookmarks).find(
    (name) => name.toLocaleLowerCase() === rawSection.toLocaleLowerCase(),
  ) ?? rawSection;

  const others = bookmarks.filter((bookmark) => bookmark !== original);
  const identity = urlIdentity(url);
  const sameUrl = others.find((bookmark) => urlIdentity(bookmark.url) === identity);
  if (sameUrl) return { ok: false, error: `“${sameUrl.title}” already uses this address.` };

  const bangs: Bang[] = [];
  for (const row of draft.bangs) {
    const rawTrigger = row.trigger.trim();
    const rawQuery = row.query.trim();
    if (!rawTrigger && !rawQuery) continue;
    if (!rawTrigger) return { ok: false, error: 'Add a trigger for each search address.' };
    const trigger = normalizeTrigger(rawTrigger);
    if (!trigger) {
      return { ok: false, error: `!${rawTrigger.replace(/^!/, '')} isn’t a valid trigger. Use 1–32 letters, numbers or hyphens.` };
    }
    if (bangs.some((bang) => bang.trigger === trigger)) {
      return { ok: false, error: `!${trigger} is listed twice.` };
    }
    const owner = others.find((bookmark) => bookmark.bangs?.some((bang) => bang.trigger === trigger));
    if (owner) return { ok: false, error: `!${trigger} is already used by “${owner.title}”.` };
    let query = '';
    if (rawQuery) {
      query = normalizeSearchUrl(rawQuery);
      if (!query) return { ok: false, error: `The search address for !${trigger} must contain %s where the search text goes.` };
    }
    bangs.push(query ? { trigger, query } : { trigger });
  }

  const saved: Bookmark = { title, url, section };
  if (bangs.length > 0) saved.bangs = bangs;
  const note = draft.note.trim();
  if (note) saved.note = note;
  const tags = normalizeTags(draft.tags.split(','));
  if (tags.length > 0) saved.tags = tags;

  if (original && original.section === section && bookmarks.includes(original)) {
    return { ok: true, bookmarks: bookmarks.map((bookmark) => (bookmark === original ? saved : bookmark)) };
  }
  return { ok: true, bookmarks: insertIntoSection(others, saved) };
}

/** Appends a bookmark after the last bookmark of its section (or at the end for a new section). */
export function insertIntoSection(bookmarks: readonly Bookmark[], bookmark: Bookmark): Bookmark[] {
  const lastIndex = bookmarks.findLastIndex((item) => item.section === bookmark.section);
  if (lastIndex < 0) return [...bookmarks, bookmark];
  return [...bookmarks.slice(0, lastIndex + 1), bookmark, ...bookmarks.slice(lastIndex + 1)];
}

export function deleteBookmark(bookmarks: readonly Bookmark[], target: Bookmark): Bookmark[] {
  return bookmarks.filter((bookmark) => bookmark !== target);
}

export type RenameResult = { ok: true; bookmarks: Bookmark[]; section: string } | { ok: false; error: string };

/** Renames a section. Renaming onto another existing section merges them. */
export function renameSection(bookmarks: readonly Bookmark[], from: string, to: string): RenameResult {
  const name = to.trim();
  if (!name) return { ok: false, error: 'Type a section name.' };
  if (name.toLocaleLowerCase() === ALL_SECTIONS.toLocaleLowerCase()) {
    return { ok: false, error: '“All” is reserved. Pick another section name.' };
  }
  const target = listSections(bookmarks).find(
    (section) => section !== from && section.toLocaleLowerCase() === name.toLocaleLowerCase(),
  ) ?? name;
  const renamed = bookmarks.map((bookmark) =>
    bookmark.section === from ? { ...bookmark, section: target } : bookmark,
  );
  // Keep merged sections contiguous.
  return { ok: true, bookmarks: groupBySection(renamed).flatMap(([, group]) => group), section: target };
}

export function deleteSection(bookmarks: readonly Bookmark[], section: string): Bookmark[] {
  return bookmarks.filter((bookmark) => bookmark.section !== section);
}

export function bookmarkSubtitle(bookmark: Bookmark): string {
  return bookmark.note || safeHostname(bookmark.url).replace(/^www\./, '');
}

/**
 * Ranks bookmarks for a free-text query. Every word must match somewhere
 * (title, bang trigger, tags, section, note or host); titles and triggers rank highest.
 */
export function searchBookmarks(bookmarks: readonly Bookmark[], query: string): Bookmark[] {
  const words = query.toLocaleLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];

  const scored: Array<{ bookmark: Bookmark; score: number; index: number }> = [];
  bookmarks.forEach((bookmark, index) => {
    const title = bookmark.title.toLocaleLowerCase();
    const titleWords = title.split(/[^\p{L}\p{N}]+/u);
    const triggers = (bookmark.bangs ?? []).map((bang) => bang.trigger);
    const tags = (bookmark.tags ?? []).map((tag) => tag.toLocaleLowerCase());
    const section = bookmark.section.toLocaleLowerCase();
    const note = (bookmark.note ?? '').toLocaleLowerCase();
    const host = safeHostname(bookmark.url).toLocaleLowerCase();

    let score = 0;
    for (const word of words) {
      const bare = word.replace(/^!/, '');
      let best = 0;
      if (triggers.includes(bare)) best = 100;
      else if (title === word) best = 90;
      else if (title.startsWith(word)) best = 80;
      else if (titleWords.some((part) => part.startsWith(word))) best = 70;
      else if (triggers.some((trigger) => trigger.startsWith(bare))) best = 60;
      else if (title.includes(word)) best = 50;
      else if (tags.some((tag) => tag.startsWith(word))) best = 40;
      else if (section.startsWith(word)) best = 30;
      else if (host.includes(word)) best = 25;
      else if (note.includes(word) || tags.some((tag) => tag.includes(word))) best = 20;
      if (best === 0) return;
      score += best;
    }
    scored.push({ bookmark, score, index });
  });

  return scored
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map((entry) => entry.bookmark);
}

export type DropPosition = 'before' | 'after';

/**
 * Moves `source` next to `target`, taking the target's section.
 * Returns null when nothing changes.
 */
export function moveBookmark(
  bookmarks: readonly Bookmark[],
  source: Bookmark,
  target: Bookmark,
  position: DropPosition,
): Bookmark[] | null {
  if (source === target || !bookmarks.includes(source) || !bookmarks.includes(target)) return null;
  const moved = source.section === target.section ? source : { ...source, section: target.section };
  const rest = bookmarks.filter((bookmark) => bookmark !== source);
  const targetIndex = rest.indexOf(target) + (position === 'after' ? 1 : 0);
  const next = [...rest.slice(0, targetIndex), moved, ...rest.slice(targetIndex)];
  return next.every((bookmark, index) => bookmark === bookmarks[index]) ? null : next;
}

/** Moves a bookmark to the end of another section, or null when it is already there. */
export function moveToSection(bookmarks: readonly Bookmark[], source: Bookmark, section: string): Bookmark[] | null {
  if (!bookmarks.includes(source) || source.section === section) return null;
  return insertIntoSection(bookmarks.filter((bookmark) => bookmark !== source), { ...source, section });
}

/** Moves a whole section before or after another, keeping order inside sections. Null when nothing changes. */
export function moveSection(
  bookmarks: readonly Bookmark[],
  source: string,
  target: string,
  position: DropPosition,
): Bookmark[] | null {
  if (source === target) return null;
  const order = listSections(bookmarks).filter((section) => section !== source);
  const targetIndex = order.indexOf(target);
  if (targetIndex < 0 || !listSections(bookmarks).includes(source)) return null;
  order.splice(targetIndex + (position === 'after' ? 1 : 0), 0, source);
  if (order.join('\n') === listSections(bookmarks).join('\n')) return null;
  const groups = new Map(groupBySection(bookmarks));
  return order.flatMap((section) => groups.get(section) ?? []);
}
