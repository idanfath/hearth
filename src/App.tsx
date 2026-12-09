import { useEffect, useRef, useState } from 'preact/hooks';
import {
  ALL_SECTIONS,
  deleteBookmark,
  deleteSection,
  listSections,
  renameSection,
  saveBookmark,
  type BookmarkDraft,
} from './bookmarks.ts';
import { describeDataError, parseHearthJson, serializeHearth, type Bookmark, type HearthData, type Settings } from './data.ts';
import { isExternalLinkDrag, readDroppedTitle, readDroppedUrl } from './drop.ts';
import { loadData, saveData, STORAGE_KEY, UNREADABLE_KEY } from './storage.ts';
import { BookmarkDialog } from './components/BookmarkDialog.tsx';
import { Logo } from './components/Logo.tsx';
import { SearchBox } from './components/SearchBox.tsx';
import { SectionDialog } from './components/SectionDialog.tsx';
import { SettingsDialog } from './components/SettingsDialog.tsx';
import { ContextMenu, type MenuItem } from './components/ContextMenu.tsx';
import { Wall, type MenuTarget } from './components/Wall.tsx';

type Modal =
  | { kind: 'bookmark'; bookmark: Bookmark | null; initial?: Partial<BookmarkDraft> }
  | { kind: 'section'; section: string }
  | { kind: 'settings' };

interface Toast {
  message: string;
  /** Data to restore on Undo. */
  previous?: HearthData;
}

const SECTION_KEY = 'hearth-section';

function readSavedSection(): string {
  try {
    return localStorage.getItem(SECTION_KEY) || ALL_SECTIONS;
  } catch {
    return ALL_SECTIONS;
  }
}

function download(filename: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const link = Object.assign(document.createElement('a'), { href: url, download: filename });
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function openUrl(url: string, newTab: boolean) {
  if (newTab) window.open(url, '_blank', 'noopener');
  else window.location.assign(url);
}

export function App() {
  const [initial] = useState(() => loadData(localStorage));
  const [data, setData] = useState(initial.data);
  const [unreadable, setUnreadable] = useState(initial.unreadable);
  const [query, setQuery] = useState('');
  const [section, setSection] = useState(readSavedSection);
  const [modal, setModal] = useState<Modal | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [linkOver, setLinkOver] = useState(false);
  const [menu, setMenu] = useState<{ x: number; y: number; items: MenuItem[] } | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const sections = listSections(data.bookmarks);
  const activeSection = section === ALL_SECTIONS || sections.includes(section) ? section : ALL_SECTIONS;

  const commit = (next: HearthData, message?: string, undoable = false) => {
    setData(next);
    setSaveError(saveData(localStorage, next));
    if (message) setToast({ message, previous: undoable ? data : undefined });
  };

  const chooseSection = (name: string) => {
    setSection(name);
    try {
      localStorage.setItem(SECTION_KEY, name);
    } catch {
      // Remembering the section is a convenience; ignore blocked storage.
    }
  };

  // Another tab saved: pick up its data.
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY) setData(loadData(localStorage).data);
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  // "/" focuses search from anywhere outside a text field.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey || modal) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest('input, textarea, select, [contenteditable="true"]')) return;
      event.preventDefault();
      searchRef.current?.focus();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [modal]);

  // Dropping a link from another page opens the add dialog, prefilled.
  // The section comes from the tab or group under the pointer, else the open section.
  const dropState = useRef({ depth: 0, section: activeSection, modal });
  dropState.current.section = activeSection;
  dropState.current.modal = modal;
  useEffect(() => {
    const isLink = (event: DragEvent) => isExternalLinkDrag([...(event.dataTransfer?.types ?? [])]);
    const inTextField = (event: DragEvent) => (event.target as Element | null)?.closest?.('input, textarea') != null;
    const reset = () => {
      dropState.current.depth = 0;
      setLinkOver(false);
    };
    const onEnter = (event: DragEvent) => {
      if (!isLink(event) || dropState.current.modal) return;
      dropState.current.depth += 1;
      setLinkOver(true);
    };
    const onLeave = (event: DragEvent) => {
      if (!isLink(event) || dropState.current.modal) return;
      dropState.current.depth -= 1;
      if (dropState.current.depth <= 0) reset();
    };
    const onOver = (event: DragEvent) => {
      if (!isLink(event) || dropState.current.modal || inTextField(event)) return;
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
    };
    const onDrop = (event: DragEvent) => {
      reset();
      if (!event.dataTransfer || !isLink(event) || dropState.current.modal || inTextField(event)) return;
      event.preventDefault();
      const url = readDroppedUrl(event.dataTransfer);
      if (!url) {
        setToast({ message: 'That drop didn’t include a web address.' });
        return;
      }
      const hovered = (event.target as Element | null)?.closest?.<HTMLElement>('[data-section]')?.dataset.section;
      const fallback = dropState.current.section === ALL_SECTIONS ? '' : dropState.current.section;
      setModal({
        kind: 'bookmark',
        bookmark: null,
        initial: { url, title: readDroppedTitle(event.dataTransfer, url), section: hovered ?? fallback },
      });
    };
    document.addEventListener('dragenter', onEnter);
    document.addEventListener('dragleave', onLeave);
    document.addEventListener('dragover', onOver);
    document.addEventListener('drop', onDrop);
    return () => {
      document.removeEventListener('dragenter', onEnter);
      document.removeEventListener('dragleave', onLeave);
      document.removeEventListener('dragover', onOver);
      document.removeEventListener('drop', onDrop);
    };
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 8000);
    return () => clearTimeout(timer);
  }, [toast]);

  const removeBookmark = (bookmark: Bookmark) =>
    commit({ ...data, bookmarks: deleteBookmark(data.bookmarks, bookmark) }, `Deleted “${bookmark.title}”.`, true);

  const removeSection = (name: string) => {
    commit({ ...data, bookmarks: deleteSection(data.bookmarks, name) }, `Deleted section “${name}”.`, true);
    chooseSection(ALL_SECTIONS);
  };

  const menuItems = (target: MenuTarget): MenuItem[] => {
    if (target.kind === 'section') {
      const name = target.section;
      return [
        { label: 'Add bookmark here', onSelect: () => setModal({ kind: 'bookmark', bookmark: null, initial: { section: name } }) },
        { label: 'Rename section', onSelect: () => setModal({ kind: 'section', section: name }) },
        { label: 'Delete section', danger: true, onSelect: () => removeSection(name) },
      ];
    }
    const { bookmark } = target;
    return [
      { label: 'Open in new tab', onSelect: () => openUrl(bookmark.url, true) },
      {
        label: 'Copy link',
        onSelect: () =>
          navigator.clipboard.writeText(bookmark.url).then(
            () => setToast({ message: 'Link copied.' }),
            () => setToast({ message: 'Couldn’t copy. Your browser blocked clipboard access.' }),
          ),
      },
      { label: 'Edit', onSelect: () => setModal({ kind: 'bookmark', bookmark }) },
      { label: 'Delete', danger: true, onSelect: () => removeBookmark(bookmark) },
    ];
  };

  const importFile = async (file: File): Promise<string | null> => {
    try {
      const imported = parseHearthJson(await file.text());
      const count = imported.bookmarks.length;
      commit(imported, `Imported ${count === 1 ? '1 bookmark' : `${count} bookmarks`}.`, true);
      return null;
    } catch (error) {
      return describeDataError(error);
    }
  };

  return (
    <div class="page">
      <header class="masthead">
        <a class="brand" href="/" aria-label="Hearth home">
          <Logo />
          <span>Hearth</span>
        </a>
        <button type="button" class="quiet-button" onClick={() => setModal({ kind: 'settings' })}>
          Settings
        </button>
      </header>

      {unreadable && (
        <div class="notice" role="alert">
          <p>
            Your saved bookmarks couldn’t be read, so Hearth started empty.
            {unreadable.kept ? ' The original is kept and won’t be overwritten.' : ' Storage is full, so the original couldn’t be kept.'}
          </p>
          <p class="notice-reason">{unreadable.reason}
          </p>
          <div class="button-row">
            {unreadable.kept && (
              <button
                type="button"
                class="quiet-button is-brass"
                onClick={() => download('hearth-unreadable.json', localStorage.getItem(UNREADABLE_KEY) ?? '')}
              >
                Download the original
              </button>
            )}
            <button type="button" class="quiet-button" onClick={() => setUnreadable(undefined)}>Dismiss</button>
          </div>
        </div>
      )}
      {saveError && <div class="notice" role="alert"><p>{saveError}</p></div>}

      <main>
        <SearchBox
          value={query}
          onChange={setQuery}
          bookmarks={data.bookmarks}
          settings={data.settings}
          inputRef={searchRef}
          onOpen={openUrl}
        />

        {!query.trim() && (data.bookmarks.length > 0 ? (
          <Wall
            bookmarks={data.bookmarks}
            sections={sections}
            section={activeSection}
            onSection={chooseSection}
            onAdd={() => setModal({ kind: 'bookmark', bookmark: null, initial: { section: activeSection === ALL_SECTIONS ? '' : activeSection } })}
            onEdit={(bookmark) => setModal({ kind: 'bookmark', bookmark })}
            onEditSection={(name) => setModal({ kind: 'section', section: name })}
            onMove={(bookmarks, message) => commit({ ...data, bookmarks }, message, Boolean(message))}
            onMenu={(at, target) => setMenu({ ...at, items: menuItems(target) })}
          />
        ) : (
          <section class="empty">
            <h2>Nothing on the wall yet</h2>
            <p>Add the sites you open every day. Give one a shortcut like <kbd>!gh</kbd> to reach it from search.</p>
            <div class="button-row">
              <button type="button" class="solid-button" onClick={() => setModal({ kind: 'bookmark', bookmark: null })}>
                Add bookmark
              </button>
              <button type="button" class="quiet-button" onClick={() => setModal({ kind: 'settings' })}>
                Import a backup
              </button>
            </div>
          </section>
        ))}
      </main>

      {linkOver && (
        <div class="link-drop" aria-hidden="true">
          <p>Drop to add a bookmark</p>
        </div>
      )}

      {menu && <ContextMenu x={menu.x} y={menu.y} items={menu.items} onClose={() => setMenu(null)} />}

      {toast && (
        <div class="toast" role="status">
          <span>{toast.message}</span>
          {toast.previous && (
            <button
              type="button"
              class="quiet-button is-brass"
              onClick={() => {
                commit(toast.previous!);
                setToast(null);
              }}
            >
              Undo
            </button>
          )}
        </div>
      )}

      {modal?.kind === 'bookmark' && (
        <BookmarkDialog
          bookmark={modal.bookmark}
          initial={modal.initial}
          sections={sections}
          onClose={() => setModal(null)}
          onSave={(draft) => {
            const result = saveBookmark(data.bookmarks, draft, modal.bookmark);
            if (!result.ok) return result.error;
            commit({ ...data, bookmarks: result.bookmarks });
            return null;
          }}
          onDelete={() => modal.bookmark && removeBookmark(modal.bookmark)}
        />
      )}

      {modal?.kind === 'section' && (
        <SectionDialog
          section={modal.section}
          count={data.bookmarks.filter((b) => b.section === modal.section).length}
          onClose={() => setModal(null)}
          onRename={(name) => {
            const result = renameSection(data.bookmarks, modal.section, name);
            if (!result.ok) return result.error;
            commit({ ...data, bookmarks: result.bookmarks });
            chooseSection(result.section);
            return null;
          }}
          onDelete={() => removeSection(modal.section)}
        />
      )}

      {modal?.kind === 'settings' && (
        <SettingsDialog
          settings={data.settings}
          bookmarkCount={data.bookmarks.length}
          onClose={() => setModal(null)}
          onSave={(settings: Settings) => commit({ ...data, settings }, 'Settings saved.')}
          onExport={() => download('hearth.json', serializeHearth(data))}
          onImport={importFile}
        />
      )}
    </div>
  );
}
