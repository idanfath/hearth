import { useState } from 'preact/hooks';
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
import { getFaviconUrl } from '../url.ts';
import { SiteIcon } from './SiteIcon.tsx';

interface WallProps {
  bookmarks: readonly Bookmark[];
  sections: readonly string[];
  section: string;
  onSection: (section: string) => void;
  onAdd: () => void;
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
function sideOf(event: DragEvent): DropPosition {
  const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
  return event.clientX < rect.left + rect.width / 2 ? 'before' : 'after';
}

function hintClass(hint: Hint | null, key: string): string {
  return hint?.key === key ? ` is-drop-${hint.position}` : '';
}

export function Wall({ bookmarks, sections, section, onSection, onAdd, onEdit, onEditSection, onMove, onMenu }: WallProps) {
  const [drag, setDrag] = useState<Drag | null>(null);
  const [hint, setHint] = useState<Hint | null>(null);
  const visible = section === ALL_SECTIONS ? bookmarks : bookmarks.filter((b) => b.section === section);
  const groups = groupBySection(visible);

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
        if (drag?.kind === 'section' && drag.section !== name) accept(event, { key: `tab:${name}`, position: sideOf(event) });
        if (drag?.kind === 'bookmark' && drag.bookmark.section !== name) accept(event, { key: `tab:${name}`, position: 'into' });
      },
      onDragLeave: () => setHint(null),
      onDrop: (event: TargetedDragEvent<HTMLButtonElement>) => {
        if (!drag) return;
        event.preventDefault();
        event.stopPropagation();
        if (drag.kind === 'section') {
          const moved = moveSection(bookmarks, drag.section, name, sideOf(event));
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
    <section class={`wall${drag ? ' is-dragging' : ''}`} aria-label="Bookmarks">
      <div class="wall-bar">
        <nav class="sections" aria-label="Sections">
          {[ALL_SECTIONS, ...sections].map((name) => (
            <button
              key={name}
              type="button"
              class={`section-tab${hintClass(hint, `tab:${name}`)}${drag?.kind === 'section' && drag.section === name ? ' is-lifted' : ''}`}
              aria-current={name === section ? 'true' : undefined}
              data-section={name === ALL_SECTIONS ? undefined : name}
              onClick={() => onSection(name)}
              {...tabProps(name)}
            >
              {name}
            </button>
          ))}
        </nav>
        <div class="wall-actions">
          {section !== ALL_SECTIONS && (
            <button type="button" class="quiet-button" onClick={() => onEditSection(section)}>
              Edit section
            </button>
          )}
          <button type="button" class="quiet-button is-brass" onClick={onAdd}>
            Add bookmark
          </button>
        </div>
      </div>

      {groups.map(([name, items]) => (
        <div class="group" key={name} data-section={name}>
          {section === ALL_SECTIONS && <h2 class="group-name">{name}</h2>}
          <ul class="tiles">
            {items.map((bookmark) => (
              <li
                class={`tile${hintClass(hint, bookmark.url)}${drag?.kind === 'bookmark' && drag.bookmark === bookmark ? ' is-lifted' : ''}`}
                key={bookmark.url}
                draggable
                onDragStart={(event) => startBookmarkDrag(event, bookmark)}
                onDragEnd={endDrag}
                onDragOver={(event) => {
                  if (drag?.kind === 'bookmark' && drag.bookmark !== bookmark) accept(event, { key: bookmark.url, position: sideOf(event) });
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
                  const moved = moveBookmark(bookmarks, drag.bookmark, bookmark, sideOf(event));
                  if (moved) onMove(moved);
                  endDrag();
                }}
              >
                <a class="tile-link" href={bookmark.url} draggable={false}>
                  <SiteIcon src={getFaviconUrl(bookmark.url) || undefined} label={bookmark.title} />
                  <span class="tile-text">
                    <span class="tile-title">{bookmark.title}</span>
                    <span class="tile-note">{bookmarkSubtitle(bookmark)}</span>
                  </span>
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
                  <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
                    <path d="M10.5 2.5l3 3L6 13H3v-3l7.5-7.5z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" />
                  </svg>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}
