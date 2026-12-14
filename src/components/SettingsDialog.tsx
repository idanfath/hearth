import { useRef, useState } from 'preact/hooks';
import { COLUMN_CHOICES, describeDataError, ENGINE_IDS, parseSettings, type EngineId, type Settings } from '../data.ts';
import { externalDragKind, findBackupFile, NOT_A_BACKUP } from '../drop.ts';
import { BUILT_IN_BANGS, ENGINES } from '../omnibar.ts';
import { Dialog, closeDialog } from './Dialog.tsx';

interface SettingsDialogProps {
  settings: Settings;
  bookmarkCount: number;
  startOnBackup?: boolean;
  onSave: (settings: Settings) => void;
  onExport: () => void;
  onImport: (file: File) => Promise<string | null>;
  onClose: () => void;
}

interface CustomRow {
  trigger: string;
  label: string;
  query: string;
}

export function SettingsDialog({ settings, bookmarkCount, startOnBackup, onSave, onExport, onImport, onClose }: SettingsDialogProps) {
  const [backup, setBackup] = useState(Boolean(startOnBackup));
  const [engine, setEngine] = useState<EngineId>(settings.engine);
  const [columns, setColumns] = useState(settings.columns);
  const [disabled, setDisabled] = useState(() => new Set(settings.disabledBangs));
  const [custom, setCustom] = useState<CustomRow[]>(() => settings.customBangs.map((bang) => ({ ...bang })));
  const [error, setError] = useState('');
  const [importError, setImportError] = useState('');
  const [fileOver, setFileOver] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const setRow = (index: number, field: keyof CustomRow, value: string) => {
    setCustom((rows) => rows.map((row, i) => (i === index ? { ...row, [field]: value } : row)));
    setError('');
  };

  const importFrom = async (file: File | undefined) => {
    const problem = file ? await onImport(file) : NOT_A_BACKUP;
    if (problem) setImportError(problem);
    else closeDialog(formRef.current);
  };

  const isFileDrag = (event: DragEvent) => externalDragKind([...(event.dataTransfer?.types ?? [])]) === 'file';

  const submit = (event: Event) => {
    event.preventDefault();
    try {
      const next = parseSettings({
        engine,
        columns,
        disabledBangs: [...disabled],
        customBangs: custom.filter((row) => row.trigger.trim() || row.label.trim() || row.query.trim()),
      });
      onSave(next);
      closeDialog(formRef.current);
    } catch (problem) {
      setError(describeDataError(problem));
    }
  };

  return (
    <Dialog title="Settings" onClose={onClose} wide>
      <form ref={formRef} class="form" onSubmit={submit} noValidate>
        <div class="settings-pages" role="group" aria-label="Settings pages">
          <button type="button" aria-pressed={!backup} onClick={() => setBackup(false)}>General</button>
          <button type="button" aria-pressed={backup} onClick={() => setBackup(true)}>Backup</button>
        </div>
        <div class="form" hidden={backup}>
          <fieldset class="choice-group">
            <legend>Web search</legend>
            <div class="choices">
              {ENGINE_IDS.map((id) => (
                <label class="choice" key={id}>
                  <input type="radio" name="engine" checked={engine === id} onChange={() => setEngine(id)} />
                  <span>{ENGINES[id].label}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset class="choice-group">
            <legend>Grid columns</legend>
            <p class="field-hint">Narrow windows show fewer.</p>
            <div class="choices">
              {COLUMN_CHOICES.map((count) => (
                <label class="choice" key={count}>
                  <input type="radio" name="columns" checked={columns === count} onChange={() => setColumns(count)} />
                  <span>{count}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset class="choice-group">
            <legend>Built-in shortcuts</legend>
            <p class="field-hint">Bookmark and custom shortcuts take priority.</p>
            <div class="choices is-grid">
              {BUILT_IN_BANGS.map((bang) => (
                <label class="choice" key={bang.trigger}>
                  <input
                    type="checkbox"
                    checked={!disabled.has(bang.trigger)}
                    onChange={(e) => {
                      const next = new Set(disabled);
                      if (e.currentTarget.checked) next.delete(bang.trigger);
                      else next.add(bang.trigger);
                      setDisabled(next);
                    }}
                  />
                  <span><span class="bang">!{bang.trigger}</span> {bang.label}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset class="bangs-editor">
            <legend>Your shortcuts</legend>
            <p class="field-hint">Search any site with <kbd>!trigger text</kbd>. The address needs <kbd>%s</kbd> where the text goes.</p>
            {custom.map((row, index) => (
              <div class="bang-row is-custom" key={index}>
                <label class="bang-trigger">
                  <span class="visually-hidden">Trigger {index + 1}</span>
                  <span class="bang-prefix" aria-hidden="true">!</span>
                  <input value={row.trigger} placeholder="docs" onInput={(e) => setRow(index, 'trigger', e.currentTarget.value)} />
                </label>
                <label>
                  <span class="visually-hidden">Name {index + 1}</span>
                  <input value={row.label} placeholder="Name" onInput={(e) => setRow(index, 'label', e.currentTarget.value)} />
                </label>
                <label class="bang-query">
                  <span class="visually-hidden">Search address {index + 1}</span>
                  <input
                    value={row.query}
                    inputMode="url"
                    placeholder="https://site.com/search?q=%s"
                    onInput={(e) => setRow(index, 'query', e.currentTarget.value)}
                  />
                </label>
                <button
                  type="button"
                  class="icon-button"
                  aria-label={`Remove shortcut ${index + 1}`}
                  onClick={() => setCustom((rows) => rows.filter((_, i) => i !== index))}
                >
                  <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                    <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
                  </svg>
                </button>
              </div>
            ))}
            <button type="button" class="quiet-button" onClick={() => setCustom((rows) => [...rows, { trigger: '', label: '', query: '' }])}>
              Add shortcut
            </button>
          </fieldset>

          {error && <p class="form-error" role="alert">{error}</p>}

          <footer class="form-footer">
            <button type="button" class="quiet-button" onClick={() => closeDialog(formRef.current)}>Cancel</button>
            <button type="submit" class="solid-button">Save settings</button>
          </footer>
        </div>
        <div
          hidden={!backup}
          class={fileOver ? 'backup-page is-over' : 'backup-page'}
          onDragOver={(e) => {
            if (!isFileDrag(e)) return;
            e.preventDefault();
            e.dataTransfer!.dropEffect = 'copy';
            setFileOver(true);
          }}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFileOver(false);
          }}
          onDrop={(e) => {
            setFileOver(false);
            if (!isFileDrag(e)) return;
            e.preventDefault();
            importFrom(findBackupFile(e.dataTransfer!.files));
          }}
        >
          <fieldset class="choice-group">
            <legend>Import and export</legend>
            <p class="field-hint">
              Export your {bookmarkCount === 1 ? 'bookmark' : `${bookmarkCount} bookmarks`} and saved settings to a JSON file.
              To import, drop a backup here or choose a file. Importing replaces both. You can undo the import immediately.
            </p>
            <div class="button-row">
              <button type="button" class="quiet-button" onClick={onExport}>Export hearth.json</button>
              <button type="button" class="solid-button" onClick={() => fileRef.current?.click()}>Import a file</button>
              <input
                ref={fileRef}
                type="file"
                accept=".json,application/json"
                hidden
                onChange={(e) => {
                  const file = e.currentTarget.files?.[0];
                  e.currentTarget.value = '';
                  if (file) importFrom(file);
                }}
              />
            </div>
            {importError && <p class="form-error" role="alert">{importError}</p>}
          </fieldset>

        </div>
      </form>
    </Dialog>
  );
}
