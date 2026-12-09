import { ALL_SECTIONS, bookmarkSubtitle, groupBySection } from '../bookmarks.ts';
import type { Bookmark } from '../data.ts';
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
}

export function Wall({ bookmarks, sections, section, onSection, onAdd, onEdit, onEditSection }: WallProps) {
  const visible = section === ALL_SECTIONS ? bookmarks : bookmarks.filter((b) => b.section === section);
  const groups = groupBySection(visible);

  return (
    <section class="wall" aria-label="Bookmarks">
      <div class="wall-bar">
        <nav class="sections" aria-label="Sections">
          {[ALL_SECTIONS, ...sections].map((name) => (
            <button
              key={name}
              type="button"
              class="section-tab"
              aria-current={name === section ? 'true' : undefined}
              onClick={() => onSection(name)}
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
        <div class="group" key={name}>
          {section === ALL_SECTIONS && <h2 class="group-name">{name}</h2>}
          <ul class="tiles">
            {items.map((bookmark) => (
              <li class="tile" key={bookmark.url}>
                <a class="tile-link" href={bookmark.url}>
                  <SiteIcon src={getFaviconUrl(bookmark.url) || undefined} label={bookmark.title} />
                  <span class="tile-text">
                    <span class="tile-title">{bookmark.title}</span>
                    <span class="tile-note">{bookmarkSubtitle(bookmark)}</span>
                  </span>
                </a>
                {bookmark.bangs && (
                  <span class="tile-bangs">
                    {bookmark.bangs.slice(0, 2).map((bang) => (
                      <span class="bang" key={bang.trigger}>!{bang.trigger}</span>
                    ))}
                    {bookmark.bangs.length > 2 && <span class="bang is-more">+{bookmark.bangs.length - 2}</span>}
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
