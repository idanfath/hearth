import type { RefObject } from 'preact';
import { useMemo, useState } from 'preact/hooks';
import type { Bookmark, Settings } from '../data.ts';
import { ENGINES, resolveInput, type Result } from '../omnibar.ts';
import { buildSearchUrl } from '../url.ts';
import { SiteIcon } from './SiteIcon.tsx';

interface SearchBoxProps {
  bookmarks: readonly Bookmark[];
  settings: Settings;
  inputRef: RefObject<HTMLInputElement | null>;
  onOpen: (url: string, newTab: boolean) => void;
}

const KIND_LABEL: Record<Result['kind'], string> = {
  bookmark: 'Bookmark',
  bang: 'Shortcut',
  url: 'Address',
  web: 'Web search',
};

export function SearchBox({ bookmarks, settings, inputRef, onOpen }: SearchBoxProps) {
  const [value, setValue] = useState('');
  const results = useMemo(() => resolveInput(value, bookmarks, settings), [value, bookmarks, settings]);
  const [selected, setSelected] = useState(0);
  const onChange = (next: string) => {
    setValue(next);
    setSelected(0);
  };
  const select = (index: number) => {
    setSelected(index);
    document.getElementById(`result-${index}`)?.scrollIntoView({ block: 'nearest' });
  };

  const active = results[Math.min(selected, results.length - 1)];
  const hasText = value.trim().length > 0;

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.isComposing) return;
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        if (results.length) select((selected + 1) % results.length);
        break;
      case 'ArrowUp':
        event.preventDefault();
        if (results.length) select((selected - 1 + results.length) % results.length);
        break;
      case 'Tab':
        if (active?.completion && !event.shiftKey) {
          event.preventDefault();
          onChange(active.completion);
        }
        break;
      case 'Enter': {
        event.preventDefault();
        const newTab = event.ctrlKey || event.metaKey;
        if (event.shiftKey && hasText) {
          onOpen(buildSearchUrl(ENGINES[settings.engine].query, value.trim()), newTab);
        } else if (active?.completion && active.completion.trim() !== value.trim()) {
          onChange(active.completion);
        } else if (active) {
          onOpen(active.url, newTab);
        }
        break;
      }
      case 'Escape':
        if (value) {
          event.preventDefault();
          onChange('');
        } else {
          (event.currentTarget as HTMLInputElement).blur();
        }
        break;
    }
  };

  return (
    <div class={hasText ? 'search is-lit' : 'search'} onFocusOut={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget as Node | null)) onChange('');
    }}>
      <label class="search-field">
        <svg class="search-glyph" width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
          <circle cx="7.5" cy="7.5" r="5.25" fill="none" stroke="currentColor" stroke-width="1.5" />
          <path d="M11.5 11.5L16 16" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
        </svg>
        <span class="visually-hidden">Search</span>
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-expanded={results.length > 0}
          aria-controls="search-results"
          aria-activedescendant={active ? `result-${selected}` : undefined}
          aria-autocomplete="list"
          autoComplete="off"
          autoCapitalize="off"
          spellcheck={false}
          autoFocus
          placeholder="Search or type a !shortcut"
          value={value}
          onInput={(event) => onChange(event.currentTarget.value)}
          onKeyDown={onKeyDown}
        />
        {!hasText && <kbd class="search-key" aria-hidden="true">/</kbd>}
      </label>

      {hasText && (
        <button type="button" class="icon-button clear-search" aria-label="Clear search"
          onClick={() => { onChange(''); inputRef.current?.focus(); }}>
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
            <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
          </svg>
        </button>
      )}
      {results.length > 0 && (
        <div class="search-panel" onMouseDown={(event) => event.preventDefault()}>
          <ul id="search-results" class="results" role="listbox" aria-label="Results">
            {results.map((result, index) => (
              <li
                key={`${result.kind}-${result.url}-${index}`}
                id={`result-${index}`}
                role="option"
                aria-selected={index === selected}
                class={index === selected ? 'result is-selected' : 'result'}
                onMouseMove={() => setSelected(index)}
                onClick={(event) => {
                  if (result.completion) onChange(result.completion);
                  else onOpen(result.url, event.ctrlKey || event.metaKey);
                }}
              >
                {result.kind === 'web' ? (
                  <span class="site-icon" aria-hidden="true">
                    <svg width="16" height="16" viewBox="0 0 18 18">
                      <circle cx="7.5" cy="7.5" r="5.25" fill="none" stroke="currentColor" stroke-width="1.5" />
                      <path d="M11.5 11.5L16 16" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
                    </svg>
                  </span>
                ) : (
                  <SiteIcon src={result.icon} label={result.title.replace(/^!/, '')} />
                )}
                <span class="result-text">
                  <span class="result-title">{result.title}</span>
                  <span class="result-detail">{result.detail}</span>
                </span>
                <span class="result-kind">{KIND_LABEL[result.kind]}</span>
              </li>
            ))}
          </ul>
          <p class="search-hint" aria-hidden="true">
            {active?.completion ? (
              <span><kbd>Tab</kbd> complete</span>
            ) : (
              <>
                <span><kbd>Enter</kbd> open</span>
                <span><kbd>Ctrl</kbd> <kbd>Enter</kbd> new tab</span>
              </>
            )}
            <span><kbd>Shift</kbd> <kbd>Enter</kbd> search {ENGINES[settings.engine].label}</span>
            <span><kbd>Esc</kbd> clear</span>
          </p>
        </div>
      )}
    </div>
  );
}
