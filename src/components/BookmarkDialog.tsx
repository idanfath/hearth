import { useRef, useState } from 'preact/hooks';
import { draftFromBookmark, type BookmarkDraft } from '../bookmarks.ts';
import type { Bookmark } from '../data.ts';
import { Dialog, closeDialog } from './Dialog.tsx';

interface BookmarkDialogProps {
  bookmark: Bookmark | null;
  /** Prefill for a new bookmark (section, and optionally url/title). */
  initial?: Partial<BookmarkDraft>;
  sections: readonly string[];
  onSave: (draft: BookmarkDraft) => string | null;
  onDelete: () => void;
  onClose: () => void;
}

export function BookmarkDialog({ bookmark, initial, sections, onSave, onDelete, onClose }: BookmarkDialogProps) {
  const [draft, setDraft] = useState<BookmarkDraft>(() => ({ ...draftFromBookmark(bookmark, ''), ...initial }));
  const [error, setError] = useState('');
  const formRef = useRef<HTMLFormElement>(null);

  const set = <K extends keyof BookmarkDraft>(key: K, value: BookmarkDraft[K]) => {
    setDraft((current) => ({ ...current, [key]: value }));
    setError('');
  };

  const setBang = (index: number, field: 'trigger' | 'query', value: string) =>
    set('bangs', draft.bangs.map((bang, i) => (i === index ? { ...bang, [field]: value } : bang)));

  const submit = (event: Event) => {
    event.preventDefault();
    const problem = onSave(draft);
    if (problem) setError(problem);
    else closeDialog(formRef.current);
  };

  return (
    <Dialog title={bookmark ? 'Edit bookmark' : 'Add bookmark'} onClose={onClose}>
      <form ref={formRef} class="form is-two-col" onSubmit={submit} noValidate>
        <label class="field">
          <span>Title</span>
          <input value={draft.title} onInput={(e) => set('title', e.currentTarget.value)} autoFocus={!initial?.title} />
        </label>
        <label class="field">
          <span>Address</span>
          <input
            value={draft.url}
            inputMode="url"
            placeholder="example.com"
            onInput={(e) => set('url', e.currentTarget.value)}
          />
        </label>
        <label class="field">
          <span>Section</span>
          <input list="section-names" value={draft.section} onInput={(e) => set('section', e.currentTarget.value)} />
          <datalist id="section-names">
            {sections.map((name) => <option key={name} value={name} />)}
          </datalist>
        </label>
        <label class="field">
          <span>Tags</span>
          <input
            value={draft.tags}
            placeholder="Comma separated, used by search"
            onInput={(e) => set('tags', e.currentTarget.value)}
          />
        </label>

        <label class="field is-full">
          <span>Note</span>
          <input
            value={draft.note}
            placeholder="Shown below the title in Grid"
            onInput={(e) => set('note', e.currentTarget.value)}
          />
        </label>

        <fieldset class="bangs-editor">
          <legend>Shortcuts</legend>
          <p class="field-hint">
            Type <kbd>!trigger</kbd> in search to open this site. Add a search address with <kbd>%s</kbd> to search it, like <kbd>!gh preact</kbd>.
          </p>
          {draft.bangs.map((bang, index) => (
            <div class="bang-row" key={index}>
              <label class="bang-trigger">
                <span class="visually-hidden">Trigger {index + 1}</span>
                <span class="bang-prefix" aria-hidden="true">!</span>
                <input value={bang.trigger} placeholder="gh" onInput={(e) => setBang(index, 'trigger', e.currentTarget.value)} />
              </label>
              <label class="bang-query">
                <span class="visually-hidden">Search address {index + 1}</span>
                <input
                  value={bang.query}
                  inputMode="url"
                  placeholder="Optional: https://site.com/search?q=%s"
                  onInput={(e) => setBang(index, 'query', e.currentTarget.value)}
                />
              </label>
              <button
                type="button"
                class="icon-button"
                aria-label={`Remove shortcut ${index + 1}`}
                onClick={() => set('bangs', draft.bangs.filter((_, i) => i !== index))}
              >
                <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                  <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
                </svg>
              </button>
            </div>
          ))}
          <button type="button" class="quiet-button" onClick={() => set('bangs', [...draft.bangs, { trigger: '', query: '' }])}>
            Add shortcut
          </button>
        </fieldset>

        {error && <p class="form-error" role="alert">{error}</p>}

        <footer class="form-footer">
          {bookmark && (
            <button
              type="button"
              class="quiet-button is-danger"
              onClick={() => {
                onDelete();
                closeDialog(formRef.current);
              }}
            >
              Delete bookmark
            </button>
          )}
          <button type="button" class="quiet-button" onClick={() => closeDialog(formRef.current)}>Cancel</button>
          <button type="submit" class="solid-button">{bookmark ? 'Save changes' : 'Add bookmark'}</button>
        </footer>
      </form>
    </Dialog>
  );
}
