import { useCallback, useMemo, useRef, useState } from 'preact/hooks';
import type { TargetedDragEvent } from 'preact';
import {
  ALL_SECTIONS,
  groupBySection,
  moveBookmark,
  moveSection,
  moveToSection,
} from '../bookmarks.ts';
import type { Bookmark } from '../data.ts';
import { BOOKMARK_DRAG, SECTION_DRAG } from '../drop.ts';
import { isSliding, useFlip } from '../flip.ts';
import { Tile } from './Tile.tsx';

interface WallProps {
  bookmarks: readonly Bookmark[];
  section: string;
  /** Most tiles per row in Grid. */
  columns: number;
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

/** Where the dragged bookmark would land: an index among the section's other bookmarks. */
interface Slot {
  section: string;
  index: number;
}

/** The drop can land below or right of this tile, past the end of its list. */
function isPast(tile: Element | undefined, event: DragEvent): boolean {
  if (!tile) return true;
  const rect = tile.getBoundingClientRect();
  return event.clientY > rect.bottom || (event.clientY > rect.top && event.clientX > rect.right);
}

/** Pointer is over the lower half. */
function isLowerHalf(element: Element, event: DragEvent): boolean {
  const rect = element.getBoundingClientRect();
  return event.clientY > rect.top + rect.height / 2;
}

export function Wall({ bookmarks, section, columns, onSection, onEdit, onEditSection, onMove, onMenu }: WallProps) {
  const [drag, setDrag] = useState<Drag | null>(null);
  /** Live preview of a bookmark drag. */
  const [slot, setSlot] = useState<Slot | null>(null);
  /** Live preview of a section drag. */
  const [order, setOrder] = useState<string[] | null>(null);
  /** The section tab a bookmark would move into. */
  const [into, setInto] = useState<string | null>(null);
  const dragged = drag?.kind === 'bookmark' ? drag.bookmark : null;
  const wallRef = useRef<HTMLElement>(null);
  const beforeMove = useFlip(wallRef, drag !== null);
  const liftFrame = useRef(0);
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
  const menuRef = useRef(onMenu);
  menuRef.current = onMenu;

  const sectionItems = new Map(grouped);
  const ordered = (order ?? [...sectionItems.keys()]).map((name): [string, readonly Bookmark[]] => [name, sectionItems.get(name) ?? []]);
  const index: [string, readonly Bookmark[]][] = [[ALL_SECTIONS, bookmarks], ...ordered];
  const groups = section === ALL_SECTIONS ? ordered : ordered.filter(([name]) => name === section);

  const othersIn = (name: string) => (sectionItems.get(name) ?? []).filter((bookmark) => bookmark !== dragged);

  /** A section's tiles with the dragged one at its slot. It also stays in its old section: removing it would end the drag. */
  const previewItems = (name: string, items: readonly Bookmark[]): readonly Bookmark[] => {
    if (!dragged || slot?.section !== name) return items;
    const others = othersIn(name);
    return [...others.slice(0, slot.index), dragged, ...others.slice(slot.index)];
  };

  const tileMenu = useCallback((event: MouseEvent, bookmark: Bookmark) => {
    event.preventDefault();
    menuRef.current(menuPoint(event), { kind: 'bookmark', bookmark });
  }, []);

  const endDrag = () => {
    cancelAnimationFrame(liftFrame.current);
    if (!drag) return;
    beforeMove();
    setDrag(null);
    setSlot(null);
    setOrder(null);
    setInto(null);
  };

  const moveSlot = (next: Slot | null) => {
    if (slot?.section === next?.section && slot?.index === next?.index) return;
    beforeMove();
    setSlot(next);
  };

  const onDragStart = (event: TargetedDragEvent<HTMLElement>) => {
    const transfer = event.dataTransfer;
    const source = (event.target as Element).closest?.<HTMLElement>('.tile, .section-tab, .group-header');
    if (!transfer || !source) return;
    let next: Drag;
    if (source.dataset.url) {
      const bookmark = bookmarks.find((item) => item.url === source.dataset.url);
      if (!bookmark) return;
      transfer.effectAllowed = 'copyMove';
      transfer.setData(BOOKMARK_DRAG, bookmark.url);
      transfer.setData('text/uri-list', bookmark.url);
      transfer.setData('text/plain', bookmark.url);
      next = { kind: 'bookmark', bookmark };
    } else {
      const name = source.closest<HTMLElement>('[data-section]')?.dataset.section;
      if (!name) return;
      transfer.effectAllowed = 'move';
      transfer.setData(SECTION_DRAG, name);
      next = { kind: 'section', section: name };
    }
    // Wait a frame so the browser's drag image shows the tile, not the empty slot.
    liftFrame.current = requestAnimationFrame(() => setDrag(next));
  };

  const accept = (event: DragEvent) => {
    event.preventDefault();
    event.stopPropagation();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
  };

  /** Moves the dragged section past the tab or group under the pointer once it crosses the middle. */
  const moveSectionPast = (event: DragEvent, element: HTMLElement | null, dragging: string) => {
    const name = element?.dataset.section;
    if (!element || !name || name === dragging || isSliding(element.querySelector('.group-header') ?? element)) return;
    const current = order ?? [...sectionItems.keys()];
    const next = current.filter((item) => item !== dragging);
    next.splice(next.indexOf(name) + (isLowerHalf(element, event) ? 1 : 0), 0, dragging);
    if (next.every((item, i) => item === current[i])) return;
    beforeMove();
    setOrder(next);
  };

  const dropSection = (dragging: string) => {
    if (!order) return;
    const at = order.indexOf(dragging);
    const moved = at > 0
      ? moveSection(bookmarks, dragging, order[at - 1], 'after')
      : moveSection(bookmarks, dragging, order[1], 'before');
    if (moved) onMove(moved);
  };

  const onGroupsOver = (event: TargetedDragEvent<HTMLElement>) => {
    if (!drag) return;
    accept(event);
    const target = event.target as Element;
    const group = target.closest<HTMLElement>('.group');
    if (drag.kind === 'section') {
      moveSectionPast(event, group, drag.section);
      return;
    }
    if (!dragged) return;
    const name = group?.dataset.section;
    if (!group || !name) return;
    const others = othersIn(name);
    const current = slot ?? { section: dragged.section, index: (sectionItems.get(dragged.section) ?? []).indexOf(dragged) };
    const here = current.section === name;
    const tile = target.closest<HTMLElement>('.tile');

    if (tile) {
      const at = others.findIndex((bookmark) => bookmark.url === tile.dataset.url);
      if (at < 0 || isSliding(tile)) return;
      // Grid tiles are all one size, so taking the tile's place puts the slot under
      // the pointer. Rows vary in height and swap at the midpoint instead.
      const after = list ? isLowerHalf(tile, event) : here && at >= current.index;
      moveSlot({ section: name, index: at + (after ? 1 : 0) });
    } else if (target.closest('.group-header')) {
      if (!here) moveSlot({ section: name, index: 0 });
    } else if (isPast([...group.querySelectorAll('.tile:not(.is-away)')].at(-1), event)) {
      moveSlot({ section: name, index: others.length });
    }
  };

  const onGroupsDrop = (event: TargetedDragEvent<HTMLElement>) => {
    if (!drag) return;
    accept(event);
    if (drag.kind === 'section') dropSection(drag.section);
    else if (dragged && slot) {
      const others = othersIn(slot.section);
      const next = others[slot.index];
      const last = others.at(-1);
      const moved = next ? moveBookmark(bookmarks, dragged, next, 'before') : last && moveBookmark(bookmarks, dragged, last, 'after');
      if (moved) onMove(moved);
    }
    endDrag();
  };

  const onTabsOver = (event: TargetedDragEvent<HTMLElement>) => {
    if (!drag) return;
    const tab = (event.target as Element).closest<HTMLElement>('.section-tab');
    const name = tab?.dataset.section;
    if (drag.kind === 'bookmark') {
      const target = name && name !== drag.bookmark.section ? name : null;
      if (target) accept(event);
      setInto(target);
      moveSlot(null);
      return;
    }
    accept(event);
    moveSectionPast(event, tab, drag.section);
  };

  const onTabsDrop = (event: TargetedDragEvent<HTMLElement>) => {
    if (!drag) return;
    accept(event);
    if (drag.kind === 'bookmark') {
      const moved = into && moveToSection(bookmarks, drag.bookmark, into);
      if (moved) onMove(moved, `Moved “${drag.bookmark.title}” to ${into}.`);
    } else {
      dropSection(drag.section);
    }
    endDrag();
  };

  /** Outside the lists a drop does nothing, so the preview goes back. */
  const onLeave = (event: TargetedDragEvent<HTMLElement>) => {
    if (!drag || event.currentTarget.contains(event.relatedTarget as Node | null)) return;
    setInto(null);
    moveSlot(null);
    if (order) {
      beforeMove();
      setOrder(null);
    }
  };

  return (
    <section
      ref={wallRef}
      class={`wall${list ? ' is-list' : ''}${drag ? ' is-dragging' : ''}`}
      style={{ '--columns': columns }}
      aria-label="Bookmarks"
      onDragStart={onDragStart}
      onDragEnd={endDrag}
    >
      <div class="wall-bar">
        <button type="button" class="section-toggle" aria-expanded={expanded} aria-controls="sections" onClick={() => setExpanded(!expanded)}>
          <span>{section === ALL_SECTIONS ? 'All bookmarks' : section}</span>
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
            <path d="M3 6l5 5 5-5" fill="none" stroke="currentColor" stroke-width="1.5" />
          </svg>
        </button>
        <nav id="sections" class="sections" aria-label="Sections" onDragOver={onTabsOver} onDragLeave={onLeave} onDrop={onTabsDrop}>
          {index.map(([name, items]) => (
            <button
              key={name}
              type="button"
              class={`section-tab${into === name ? ' is-drop-into' : ''}${drag?.kind === 'section' && drag.section === name ? ' is-lifted' : ''}`}
              aria-current={name === section ? 'true' : undefined}
              data-section={name === ALL_SECTIONS ? undefined : name}
              onClick={() => {
                onSection(name);
                setExpanded(false);
                window.scrollTo(0, 0);
              }}
              draggable={name !== ALL_SECTIONS}
              onContextMenu={(event) => {
                if (name === ALL_SECTIONS) return;
                event.preventDefault();
                onMenu(menuPoint(event), { kind: 'section', section: name });
              }}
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

      <div class="groups" onDragOver={onGroupsOver} onDragLeave={onLeave} onDrop={onGroupsDrop}>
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
          <div class={drag?.kind === 'section' && drag.section === name ? 'group is-lifted' : 'group'} key={name} data-section={name}>
            {section === ALL_SECTIONS && (
              <h2
                class="group-header"
                draggable
                onContextMenu={(event) => {
                  event.preventDefault();
                  onMenu(menuPoint(event), { kind: 'section', section: name });
                }}
              >
                <button type="button" onClick={() => { onSection(name); window.scrollTo(0, 0); }}>
                  {name} <span class="count">{items.length}</span>
                </button>
              </h2>
            )}
            <ul class="tiles">
              {previewItems(name, items).map((bookmark) => (
                <Tile
                  key={bookmark.url}
                  bookmark={bookmark}
                  list={list}
                  drag={bookmark !== dragged ? undefined : slot && slot.section !== name ? 'away' : 'lifted'}
                  onEdit={onEdit}
                  onMenu={tileMenu}
                />
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
