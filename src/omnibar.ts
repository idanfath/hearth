import { searchBookmarks } from './bookmarks.ts';
import type { Bookmark, CustomBang, EngineId, Settings } from './data.ts';
import { buildSearchUrl, detectDirectUrl, getFaviconUrl, normalizeTrigger } from './url.ts';

export interface Engine {
  id: EngineId;
  label: string;
  query: string;
}

export const ENGINES: Record<EngineId, Engine> = {
  duckduckgo: { id: 'duckduckgo', label: 'DuckDuckGo', query: 'https://duckduckgo.com/?q=%s' },
  google: { id: 'google', label: 'Google', query: 'https://www.google.com/search?q=%s' },
  brave: { id: 'brave', label: 'Brave Search', query: 'https://search.brave.com/search?q=%s' },
  kagi: { id: 'kagi', label: 'Kagi', query: 'https://kagi.com/search?q=%s' },
  perplexity: { id: 'perplexity', label: 'Perplexity', query: 'https://www.perplexity.ai/search?q=%s' },
};

export const BUILT_IN_BANGS: readonly CustomBang[] = [
  { trigger: 'g', label: 'Google', query: 'https://www.google.com/search?q=%s' },
  { trigger: 'ddg', label: 'DuckDuckGo', query: 'https://duckduckgo.com/?q=%s' },
  { trigger: 'br', label: 'Brave Search', query: 'https://search.brave.com/search?q=%s' },
  { trigger: 'kagi', label: 'Kagi', query: 'https://kagi.com/search?q=%s' },
  { trigger: 'ppx', label: 'Perplexity', query: 'https://www.perplexity.ai/search?q=%s' },
  { trigger: 'w', label: 'Wikipedia', query: 'https://en.wikipedia.org/w/index.php?search=%s' },
  { trigger: 'yt', label: 'YouTube', query: 'https://www.youtube.com/results?search_query=%s' },
  { trigger: 'gh', label: 'GitHub', query: 'https://github.com/search?q=%s' },
  { trigger: 'npm', label: 'npm', query: 'https://www.npmjs.com/search?q=%s' },
  { trigger: 'mdn', label: 'MDN', query: 'https://developer.mozilla.org/en-US/search?q=%s' },
  { trigger: 'so', label: 'Stack Overflow', query: 'https://stackoverflow.com/search?q=%s' },
  { trigger: 'hn', label: 'Hacker News', query: 'https://hn.algolia.com/?q=%s' },
  { trigger: 'r', label: 'Reddit', query: 'https://www.reddit.com/search/?q=%s' },
  { trigger: 'maps', label: 'Google Maps', query: 'https://www.google.com/maps/search/%s' },
];

/** One row in the results list. Enter on a row opens `url`. */
export interface Result {
  kind: 'bookmark' | 'bang' | 'url' | 'web';
  title: string;
  detail: string;
  url: string;
  icon?: string;
  /** For `!` completions: the text Tab fills in. */
  completion?: string;
  bookmark?: Bookmark;
}

interface ResolvedBang {
  trigger: string;
  label: string;
  /** Where a bare `!trigger` goes. */
  home: string;
  /** Search template, when the bang can search. */
  query?: string;
  bookmark?: Bookmark;
}

function originOf(template: string): string {
  try {
    return `${new URL(template.replaceAll('%s', '')).origin}/`;
  } catch {
    return '';
  }
}

/** All bangs in priority order: bookmarks, then custom, then enabled built-ins. Earlier triggers win. */
export function collectBangs(bookmarks: readonly Bookmark[], settings: Settings): ResolvedBang[] {
  const byTrigger = new Map<string, ResolvedBang>();
  for (const bookmark of bookmarks) {
    for (const bang of bookmark.bangs ?? []) {
      if (byTrigger.has(bang.trigger)) continue;
      byTrigger.set(bang.trigger, {
        trigger: bang.trigger,
        label: bookmark.title,
        home: bookmark.url,
        query: bang.query,
        bookmark,
      });
    }
  }
  const disabled = new Set(settings.disabledBangs);
  const sources = [
    ...settings.customBangs,
    ...BUILT_IN_BANGS.filter((bang) => !disabled.has(bang.trigger)),
  ];
  for (const bang of sources) {
    if (byTrigger.has(bang.trigger)) continue;
    byTrigger.set(bang.trigger, {
      trigger: bang.trigger,
      label: bang.label,
      home: originOf(bang.query),
      query: bang.query,
    });
  }
  return [...byTrigger.values()];
}

function webResult(text: string, settings: Settings): Result {
  const engine = ENGINES[settings.engine];
  return {
    kind: 'web',
    title: text,
    detail: `Search ${engine.label}`,
    url: buildSearchUrl(engine.query, text),
  };
}

function bookmarkResult(bookmark: Bookmark): Result {
  return {
    kind: 'bookmark',
    title: bookmark.title,
    detail: bookmark.section,
    url: bookmark.url,
    icon: getFaviconUrl(bookmark.url) || undefined,
    bookmark,
  };
}

const MAX_BOOKMARK_RESULTS = 6;

/**
 * Turns search-box input into result rows. The first row is what Enter opens.
 *
 * - `!gh react`  searches with the `!gh` bang
 * - `!gh`        opens the bang's site; a partial `!g` lists matching bangs
 * - `github.com` opens the address
 * - anything else lists matching bookmarks, then a web search
 */
export function resolveInput(input: string, bookmarks: readonly Bookmark[], settings: Settings): Result[] {
  const text = input.trim();
  if (!text) return [];

  if (text.startsWith('!')) {
    const [token, ...restWords] = text.slice(1).split(/\s+/);
    const rest = restWords.join(' ');
    const trigger = normalizeTrigger(token);
    const bangs = collectBangs(bookmarks, settings);
    const bang = trigger ? bangs.find((entry) => entry.trigger === trigger) : undefined;

    if (bang && rest) {
      if (bang.query) {
        return [{
          kind: 'bang',
          title: rest,
          detail: `Search ${bang.label}`,
          url: buildSearchUrl(bang.query, rest),
          icon: getFaviconUrl(bang.home) || undefined,
          bookmark: bang.bookmark,
        }];
      }
      return [webResult(rest, settings)];
    }

    const prefix = token.toLowerCase();
    const matches = rest
      ? []
      : bangs
        .filter((entry) => entry.trigger.startsWith(prefix))
        .sort((a, b) => Number(b.trigger === prefix) - Number(a.trigger === prefix) || a.trigger.length - b.trigger.length)
        .slice(0, 8);
    if (matches.length > 0) {
      return matches.map((entry) => ({
        kind: 'bang',
        title: `!${entry.trigger}`,
        detail: entry.label,
        url: entry.home,
        icon: getFaviconUrl(entry.home) || undefined,
        completion: `!${entry.trigger} `,
        bookmark: entry.bookmark,
      }));
    }
    return rest || token ? [webResult(rest || text, settings)] : [];
  }

  const direct = detectDirectUrl(text);
  const matches = searchBookmarks(bookmarks, text).slice(0, MAX_BOOKMARK_RESULTS).map(bookmarkResult);
  if (direct) {
    return [
      { kind: 'url', title: text, detail: 'Open address', url: direct, icon: getFaviconUrl(direct) || undefined },
      ...matches,
    ];
  }
  return [...matches, webResult(text, settings)];
}
