import { Component } from 'preact';
import { bookmarkSubtitle } from '../bookmarks.ts';
import type { Bookmark } from '../data.ts';
import { getFaviconUrl, safeHostname } from '../url.ts';
import { SiteIcon } from './SiteIcon.tsx';

interface TileProps {
  bookmark: Bookmark;
  list: boolean;
  /** `lifted` marks where a dragged tile will land; `away` hides it while it previews in another section. */
  drag?: 'lifted' | 'away';
  onEdit: (bookmark: Bookmark) => void;
  onMenu: (event: MouseEvent, bookmark: Bookmark) => void;
}

export class Tile extends Component<TileProps> {
  /** A drag re-renders the wall at every step; only the tiles that changed should follow. */
  shouldComponentUpdate(next: TileProps) {
    return next.bookmark !== this.props.bookmark || next.list !== this.props.list || next.drag !== this.props.drag
      || next.onEdit !== this.props.onEdit || next.onMenu !== this.props.onMenu;
  }

  render({ bookmark, list, drag, onEdit, onMenu }: TileProps) {
    return (
      <li
        class={drag ? `tile is-${drag}` : 'tile'}
        data-url={bookmark.url}
        draggable
        onContextMenu={(event) => onMenu(event, bookmark)}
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
    );
  }
}
