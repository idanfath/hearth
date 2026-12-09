import { useRef, useState } from 'preact/hooks';
import { Dialog, closeDialog } from './Dialog.tsx';

interface SectionDialogProps {
  section: string;
  count: number;
  onRename: (name: string) => string | null;
  onDelete: () => void;
  onClose: () => void;
}

export function SectionDialog({ section, count, onRename, onDelete, onClose }: SectionDialogProps) {
  const [name, setName] = useState(section);
  const [error, setError] = useState('');
  const formRef = useRef<HTMLFormElement>(null);

  return (
    <Dialog title="Edit section" onClose={onClose}>
      <form
        ref={formRef}
        class="form"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          const problem = name.trim() === section ? null : onRename(name);
          if (problem) setError(problem);
          else closeDialog(formRef.current);
        }}
      >
        <label class="field">
          <span>Name</span>
          <input value={name} autoFocus onInput={(e) => { setName(e.currentTarget.value); setError(''); }} />
        </label>
        <p class="field-hint">Using the name of another section merges the two.</p>
        {error && <p class="form-error" role="alert">{error}</p>}
        <footer class="form-footer">
          <button
            type="button"
            class="quiet-button is-danger"
            onClick={() => {
              onDelete();
              closeDialog(formRef.current);
            }}
          >
            Delete section and its {count === 1 ? 'bookmark' : `${count} bookmarks`}
          </button>
          <button type="button" class="quiet-button" onClick={() => closeDialog(formRef.current)}>Cancel</button>
          <button type="submit" class="solid-button">Save changes</button>
        </footer>
      </form>
    </Dialog>
  );
}
