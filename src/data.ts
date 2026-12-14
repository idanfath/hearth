import { normalizeSearchUrl, normalizeTrigger, normalizeUrl, urlIdentity } from './url.ts';

/** A `!trigger` shortcut. With `query` (a URL containing %s), `!trigger text` searches that site. */
export interface Bang {
  trigger: string;
  query?: string;
}

export interface Bookmark {
  title: string;
  url: string;
  section: string;
  bangs?: Bang[];
  note?: string;
  tags?: string[];
}

export interface CustomBang {
  trigger: string;
  label: string;
  query: string;
}

export type EngineId = 'duckduckgo' | 'google' | 'brave' | 'kagi' | 'perplexity';

export interface Settings {
  engine: EngineId;
  /** Most tiles per row in Grid. Narrow windows fit fewer. */
  columns: number;
  disabledBangs: string[];
  customBangs: CustomBang[];
}

export interface HearthData {
  bookmarks: Bookmark[];
  settings: Settings;
}

export const ENGINE_IDS: readonly EngineId[] = ['duckduckgo', 'google', 'brave', 'kagi', 'perplexity'];

export const COLUMN_CHOICES: readonly number[] = [2, 3, 4, 5];

export const DEFAULT_SETTINGS: Settings = {
  engine: 'duckduckgo',
  columns: 3,
  disabledBangs: [],
  customBangs: [],
};

export const EMPTY_DATA: HearthData = { bookmarks: [], settings: DEFAULT_SETTINGS };

/** Thrown for data that is well-formed JSON but not valid Hearth data. Messages are user-facing. */
export class DataError extends Error {}

const BOOKMARK_FIELDS = new Set(['title', 'url', 'section', 'bangs', 'note', 'tags']);
const BANG_FIELDS = new Set(['trigger', 'query']);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Trims, de-duplicates (case-insensitive) and drops empty tags. */
export function normalizeTags(tags: readonly string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of tags) {
    const tag = raw.trim();
    const key = tag.toLocaleLowerCase();
    if (!tag || seen.has(key)) continue;
    seen.add(key);
    result.push(tag);
  }
  return result;
}

function describe(index: number, record: Record<string, unknown>): string {
  const title = typeof record.title === 'string' && record.title.trim()
    ? ` (“${record.title.trim()}”)`
    : '';
  return `Bookmark ${index + 1}${title}`;
}

/** Validates an array of bookmarks. Unknown fields are rejected so stale data fails loudly. */
export function parseBookmarkList(value: unknown): Bookmark[] {
  if (!Array.isArray(value)) throw new DataError('Bookmarks must be a list.');

  const triggerOwners = new Map<string, string>();
  const identities = new Map<string, string>();

  return value.map((item, index) => {
    if (!isRecord(item)) throw new DataError(`Bookmark ${index + 1} must be an object.`);
    const where = describe(index, item);

    for (const key of Object.keys(item)) {
      if (!BOOKMARK_FIELDS.has(key)) {
        throw new DataError(`${where} has an unsupported field “${key}”. Bookmarks take title, url, section, bangs, note and tags.`);
      }
    }
    for (const field of ['title', 'url', 'section'] as const) {
      if (typeof item[field] !== 'string' || !item[field].trim()) {
        throw new DataError(`${where} needs a “${field}”.`);
      }
    }

    const url = normalizeUrl(item.url as string);
    if (!url) throw new DataError(`${where} has an invalid url. Use an http:// or https:// address.`);
    const identity = urlIdentity(url);
    const duplicateOf = identities.get(identity);
    if (duplicateOf) throw new DataError(`${where} has the same url as ${duplicateOf}.`);
    identities.set(identity, where);

    const bookmark: Bookmark = {
      title: (item.title as string).trim(),
      url,
      section: (item.section as string).trim(),
    };

    if (item.bangs !== undefined) {
      if (!Array.isArray(item.bangs)) throw new DataError(`${where}: “bangs” must be a list.`);
      const bangs: Bang[] = [];
      item.bangs.forEach((rawBang, bangIndex) => {
        const bangWhere = `${where}, bang ${bangIndex + 1}`;
        if (!isRecord(rawBang)) throw new DataError(`${bangWhere} must be an object.`);
        for (const key of Object.keys(rawBang)) {
          if (!BANG_FIELDS.has(key)) {
            throw new DataError(`${bangWhere} has an unsupported field “${key}”. Bangs take trigger and query.`);
          }
        }
        const trigger = typeof rawBang.trigger === 'string' ? normalizeTrigger(rawBang.trigger) : '';
        if (!trigger) {
          throw new DataError(`${bangWhere} needs a trigger of 1–32 letters, numbers or hyphens.`);
        }
        const owner = triggerOwners.get(trigger);
        if (owner) throw new DataError(`${bangWhere}: !${trigger} is already used by ${owner}.`);
        triggerOwners.set(trigger, where);

        let query: string | undefined;
        if (rawBang.query !== undefined) {
          if (typeof rawBang.query !== 'string') throw new DataError(`${bangWhere}: “query” must be text.`);
          if (rawBang.query.trim()) {
            query = normalizeSearchUrl(rawBang.query);
            if (!query) {
              throw new DataError(`${bangWhere}: “query” must be an http(s) address containing %s.`);
            }
          }
        }
        bangs.push(query ? { trigger, query } : { trigger });
      });
      if (bangs.length > 0) bookmark.bangs = bangs;
    }

    if (item.note !== undefined) {
      if (typeof item.note !== 'string') throw new DataError(`${where}: “note” must be text.`);
      if (item.note.trim()) bookmark.note = item.note.trim();
    }

    if (item.tags !== undefined) {
      if (!Array.isArray(item.tags) || item.tags.some((tag) => typeof tag !== 'string')) {
        throw new DataError(`${where}: “tags” must be a list of text.`);
      }
      const tags = normalizeTags(item.tags as string[]);
      if (tags.length > 0) bookmark.tags = tags;
    }

    return bookmark;
  });
}

export function parseSettings(value: unknown): Settings {
  if (value === undefined) return DEFAULT_SETTINGS;
  if (!isRecord(value)) throw new DataError('Settings must be an object.');

  const engine = value.engine ?? DEFAULT_SETTINGS.engine;
  if (typeof engine !== 'string' || !ENGINE_IDS.includes(engine as EngineId)) {
    throw new DataError(`Unknown search engine “${String(engine)}”. Use one of: ${ENGINE_IDS.join(', ')}.`);
  }

  const columns = value.columns ?? DEFAULT_SETTINGS.columns;
  if (!COLUMN_CHOICES.includes(columns as number)) {
    throw new DataError(`“columns” must be one of: ${COLUMN_CHOICES.join(', ')}.`);
  }

  const rawDisabled = value.disabledBangs ?? [];
  if (!Array.isArray(rawDisabled) || rawDisabled.some((entry) => typeof entry !== 'string')) {
    throw new DataError('“disabledBangs” must be a list of triggers.');
  }
  const disabledBangs = [...new Set(
    (rawDisabled as string[]).map(normalizeTrigger).filter(Boolean),
  )];

  const rawCustom = value.customBangs ?? [];
  if (!Array.isArray(rawCustom)) throw new DataError('“customBangs” must be a list.');
  const seen = new Set<string>();
  const customBangs = rawCustom.map((entry, index): CustomBang => {
    const where = `Custom bang ${index + 1}`;
    if (!isRecord(entry)) throw new DataError(`${where} must be an object.`);
    const trigger = typeof entry.trigger === 'string' ? normalizeTrigger(entry.trigger) : '';
    if (!trigger) throw new DataError(`${where} needs a trigger of 1–32 letters, numbers or hyphens.`);
    if (seen.has(trigger)) throw new DataError(`${where}: !${trigger} is listed twice.`);
    seen.add(trigger);
    const label = typeof entry.label === 'string' ? entry.label.trim() : '';
    if (!label) throw new DataError(`${where} (!${trigger}) needs a label.`);
    const query = typeof entry.query === 'string' ? normalizeSearchUrl(entry.query) : '';
    if (!query) throw new DataError(`${where} (!${trigger}) needs a query: an http(s) address containing %s.`);
    return { trigger, label, query };
  });

  return { engine: engine as EngineId, columns: columns as number, disabledBangs, customBangs };
}

/**
 * Parses a `hearth.json` export. A bare array is accepted as a bookmarks-only file.
 * Throws SyntaxError for invalid JSON and DataError for invalid content.
 */
export function parseHearthJson(text: string): HearthData {
  const value: unknown = JSON.parse(text.replace(/^﻿/, ''));
  if (Array.isArray(value)) {
    return { bookmarks: parseBookmarkList(value), settings: DEFAULT_SETTINGS };
  }
  if (!isRecord(value) || value.hearth !== 1) {
    throw new DataError('This is not a Hearth file. Export one from Hearth, or use a plain list of bookmarks.');
  }
  return {
    bookmarks: parseBookmarkList(value.bookmarks ?? []),
    settings: parseSettings(value.settings),
  };
}

export function serializeHearth(data: HearthData): string {
  return `${JSON.stringify({ hearth: 1, bookmarks: data.bookmarks, settings: data.settings }, null, 2)}\n`;
}

/** Explains a parse failure in one sentence. */
export function describeDataError(error: unknown): string {
  if (error instanceof SyntaxError) return 'The file is not valid JSON. Check that it is a Hearth export.';
  if (error instanceof DataError) return error.message;
  return 'The file could not be read.';
}
