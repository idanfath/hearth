import { describeDataError, EMPTY_DATA, parseHearthJson, serializeHearth, type HearthData } from './data.ts';

export const STORAGE_KEY = 'hearth';
/** Raw copy of stored data that could not be read. Never overwritten by normal saves. */
export const UNREADABLE_KEY = 'hearth-unreadable';

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

export interface LoadResult {
  data: HearthData;
  /** Set when stored data existed but could not be read; the raw text is kept under UNREADABLE_KEY. */
  unreadable?: { kept: boolean; reason: string };
}

export function loadData(storage: StorageLike): LoadResult {
  let raw: string | null;
  try {
    raw = storage.getItem(STORAGE_KEY);
  } catch {
    return { data: EMPTY_DATA };
  }
  if (!raw) return { data: EMPTY_DATA };

  try {
    return { data: parseHearthJson(raw) };
  } catch (error) {
    const reason = describeDataError(error);
    try {
      storage.setItem(UNREADABLE_KEY, raw);
      return { data: EMPTY_DATA, unreadable: { kept: true, reason } };
    } catch {
      return { data: EMPTY_DATA, unreadable: { kept: false, reason } };
    }
  }
}

/** Returns an error message, or null on success. */
export function saveData(storage: StorageLike, data: HearthData): string | null {
  try {
    storage.setItem(STORAGE_KEY, serializeHearth(data));
    return null;
  } catch {
    return 'Couldn’t save. Browser storage is full or blocked; export your bookmarks to keep them.';
  }
}
