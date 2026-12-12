import { useMemo, useState } from 'preact/hooks';
import type { TargetedDragEvent } from 'preact';
import {
  ALL_SECTIONS,
  bookmarkSubtitle,
  groupBySection,
  moveBookmark,
  moveSection,
  moveToSection,
  type DropPosition,
} from '../bookmarks.ts';
import type { Bookmark } from '../data.ts';
import { BOOKMARK_DRAG, SECTION_DRAG } from '../drop.ts';
import { getFaviconUrl, safeHostname } from '../url.ts';
import { SiteIcon } from './SiteIcon.tsx';

interface WallProps {
  bookmarks: readonly Bookmark[];
  section: string;
  onSection: (section: string) => void;
  onEdit: (bookmark: Bookmark) => void;
  onEditSection: (section: string) => void;
  /** A drag rearranged the wall. `message` is set when the moved bookmark left the view. */
  onMove: (bookmarks: Bookmark[], message?: string) => void;
  /** Right-click (or the menu key) on a tile or section tab. */
  onMenu: (at: { x: number; y: number }, target: MenuTarget) => void;
}

export type MenuTarget = { kind: 'bookmark'; bookmark: Bookmark } | { kind: 'section'; section: string };

/** Pointer position, or the element's corner when the menu key opened it. */
function menuPoint(event: MouseEvent): { x: number; y: number } {
  if (event.clientX || event.clientY) return { x: event.clientX, y: event.clientY };
  const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
  return { x: rect.left + 12, y: rect.bottom - 4 };
}

type Drag = { kind: 'bookmark'; bookmark: Bookmark } | { kind: 'section'; section: string };

/** Where a drop would land: next to a tile or tab, or into a section tab. */
type Hint = { key: string; position: DropPosition | 'into' };

/** Before or after, by which half of the element the pointer is over. */
function sideOf(event: DragEvent, vertical: boolean): DropPosition {
  if (vertical) return sectionSide(event);
  const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
  return event.clientX < rect.left + rect.width / 2 ? 'before' : 'after';
}

function sectionSide(event: DragEvent): DropPosition {
  const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
  return event.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
}

function hintClass(hint: Hint | null, key: string): string {
  return hint?.key === key ? ` is-drop-${hint.position}` : '';
}

export function Wall({ bookmarks, section, onSection, onEdit, onEditSection, onMove, onMenu }: WallProps) {
  const [drag, setDrag] = useState<Drag | null>(null);
  const [hint, setHint] = useState<Hint | null>(null);
  const [list, setList] = useState(() => {
    try { return localStorage.getItem('hearth-view') === 'list'; }
    catch { return false; }
  });
  const changeView = (next: boolean) => {
    setList(next);
    try { localStorage.setItem('hearth-view', next ? 'list' : 'grid'); }
    catch { /* View selection still works for this tab. */ }
  };
  const [expanded, setExpanded] = useState(false);
  const grouped = useMemo(() => groupBySection(bookmarks), [bookmarks]);
  const groups = section === ALL_SECTIONS ? grouped : grouped.filter(([name]) => name === section);

  const index: [string, readonly Bookmark[]][] = [[ALL_SECTIONS, bookmarks], ...grouped];

  const endDrag = () => {
    setDrag(null);
    setHint(null);
  };

  const accept = (event: DragEvent, next: Hint) => {
    event.preventDefault();
    event.stopPropagation();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
    if (hint?.key !== next.key || hint.position !== next.position) setHint(next);
  };

  const startBookmarkDrag = (event: TargetedDragEvent<HTMLElement>, bookmark: Bookmark) => {
    const transfer = event.dataTransfer;
    if (!transfer) return;
    transfer.effectAllowed = 'copyMove';
    transfer.setData(BOOKMARK_DRAG, bookmark.url);
    transfer.setData('text/uri-list', bookmark.url);
    transfer.setData('text/plain', bookmark.url);
    setDrag({ kind: 'bookmark', bookmark });
  };

  const tabProps = (name: string) => {
    if (name === ALL_SECTIONS) return {};
    return {
      draggable: true,
      onContextMenu: (event: MouseEvent) => {
        event.preventDefault();
        onMenu(menuPoint(event), { kind: 'section', section: name });
      },
      onDragStart: (event: TargetedDragEvent<HTMLButtonElement>) => {
        if (!event.dataTransfer) return;
        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData(SECTION_DRAG, name);
        setDrag({ kind: 'section', section: name });
      },
      onDragEnd: endDrag,
      onDragOver: (event: TargetedDragEvent<HTMLButtonElement>) => {
        if (drag?.kind === 'section' && drag.section !== name) accept(event, { key: `tab:${name}`, position: sectionSide(event) });
        if (drag?.kind === 'bookmark' && drag.bookmark.section !== name) accept(event, { key: `tab:${name}`, position: 'into' });
      },
      onDragLeave: () => setHint(null),
      onDrop: (event: TargetedDragEvent<HTMLButtonElement>) => {
        if (!drag) return;
        event.preventDefault();
        event.stopPropagation();
        if (drag.kind === 'section') {
          const moved = moveSection(bookmarks, drag.section, name, sectionSide(event));
          if (moved) onMove(moved);
        } else {
          const moved = moveToSection(bookmarks, drag.bookmark, name);
          if (moved) onMove(moved, `Moved “${drag.bookmark.title}” to ${name}.`);
        }
        endDrag();
      },
    };
  };

  return (
    <section class={`wall${list ? ' is-list' : ''}${drag ? ' is-dragging' : ''}`} aria-label="Bookmarks">
      <div class="wall-bar">
        <button type="button" class="section-toggle" aria-expanded={expanded} aria-controls="sections" onClick={() => setExpanded(!expanded)}>
          <span>{section === ALL_SECTIONS ? 'All bookmarks' : section}</span>
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
            <path d="M3 6l5 5 5-5" fill="none" stroke="currentColor" stroke-width="1.5" />
          </svg>
        </button>
        <nav id="sections" class="sections" aria-label="Sections">
          {index.map(([name, items]) => (
            <button
              key={name}
              type="button"
              class={`section-tab${hintClass(hint, `tab:${name}`)}${drag?.kind === 'section' && drag.section === name ? ' is-lifted' : ''}`}
              aria-current={name === section ? 'true' : undefined}
              data-section={name === ALL_SECTIONS ? undefined : name}
              onClick={() => {
                onSection(name);
                setExpanded(false);
                window.scrollTo(0, 0);
              }}
              {...tabProps(name)}
            >
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" aria-hidden="true">
                <path d={name === ALL_SECTIONS ? 'M4 2h8v12l-4-3-4 3z' : 'M1.5 4a1 1 0 0 1 1-1H6l2 2h5.5a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1z'} />
              </svg>
              <span>{name === ALL_SECTIONS ? 'All bookmarks' : name}</span>
              <span class="count">{items.length}</span>
            </button>
          ))}
        </nav>
      </div>

      <div class="groups">
        <div class="library-header">
          <h1>{section === ALL_SECTIONS ? 'All bookmarks' : section}</h1>
          {section !== ALL_SECTIONS && (
            <button type="button" class="quiet-button" onClick={() => onEditSection(section)}>Edit section</button>
          )}
          <div class="views" role="group" aria-label="Bookmark view">
            <button class="icon-button" type="button" aria-label="Grid view" title="Grid view" aria-pressed={!list} onClick={() => changeView(false)}>
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" aria-hidden="true">
                <path d="M2 2h4.5v4.5H2zM9.5 2H14v4.5H9.5zM2 9.5h4.5V14H2zM9.5 9.5H14V14H9.5z" />
              </svg>
            </button>
            <button class="icon-button" type="button" aria-label="List view" title="List view with notes and tags" aria-pressed={list} onClick={() => changeView(true)}>
              <svg width="16" height="16" viewBox="0 0 16 16" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true">
                <path d="M2 3h1m3 0h8M2 8h1m3 0h8M2 13h1m3 0h8" />
              </svg>
            </button>
          </div>
        </div>
        {groups.map(([name, items]) => (
          <div class="group" key={name} data-section={name}>
            {section === ALL_SECTIONS && (
              <h2 class="group-header">
                <button type="button" onClick={() => { onSection(name); window.scrollTo(0, 0); }}>
                  {name} <span class="count">{items.length}</span>
                </button>
              </h2>
            )}
            <ul class="tiles">
              {items.map((bookmark) => (
                <li
                  class={`tile${hintClass(hint, bookmark.url)}${drag?.kind === 'bookmark' && drag.bookmark === bookmark ? ' is-lifted' : ''}`}
                  key={bookmark.url}
                  draggable
                  onDragStart={(event) => startBookmarkDrag(event, bookmark)}
                  onDragEnd={endDrag}
                  onDragOver={(event) => {
                    if (drag?.kind === 'bookmark' && drag.bookmark !== bookmark) accept(event, { key: bookmark.url, position: sideOf(event, list) });
                  }}
                  onDragLeave={() => setHint(null)}
                  onContextMenu={(event) => {
                    event.preventDefault();
                    onMenu(menuPoint(event), { kind: 'bookmark', bookmark });
                  }}
                  onDrop={(event) => {
                    if (drag?.kind !== 'bookmark') return;
                    event.preventDefault();
                    event.stopPropagation();
                    const moved = moveBookmark(bookmarks, drag.bookmark, bookmark, sideOf(event, list));
                    if (moved) onMove(moved);
                    endDrag();
                  }}
                >
                  <a class="tile-link" href={bookmark.url} title={bookmark.title + ' — ' + (bookmark.note || bookmark.url)} draggable={false}>
                    <SiteIcon src={getFaviconUrl(bookmark.url) || undefined} label={bookmark.title} />
                    <span class="tile-text">
                      <span class="tile-title">{bookmark.title}</span>
                      <span class="tile-subtitle">{list ? safeHostname(bookmark.url).replace(/^www\./, '') : bookmarkSubtitle(bookmark)}</span>
                    </span>
                    {list && (bookmark.note || bookmark.tags?.length) && (
                      <span class="tile-details">
                        {bookmark.note}
                        {bookmark.tags?.length && <span class="tile-tags">{bookmark.tags.join(' · ')}</span>}
                      </span>
                    )}
                  </a>
                  {bookmark.bangs && (
                    <span class="tile-bangs">
                      <span class="bang">!{bookmark.bangs[0].trigger}</span>
                      {bookmark.bangs.length > 1 && <span class="bang is-more">+{bookmark.bangs.length - 1}</span>}
                    </span>
                  )}
                  <button
                    type="button"
                    class="tile-edit"
                    aria-label={`Edit ${bookmark.title}`}
                    onClick={() => onEdit(bookmark)}
                  >
                    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                      <path d="M10.5 2.5l3 3L6 13H3v-3l7.5-7.5z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" />
                    </svg>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
