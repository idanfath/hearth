import type { DropKind } from '../drop.ts';

interface EmptyHearthProps {
  /** What is being dragged over the page, if anything. The fire flares up for it. */
  dropping: DropKind | null;
  onAdd: () => void;
  onImport: () => void;
}

export function EmptyHearth({ dropping, onAdd, onImport }: EmptyHearthProps) {
  return (
    <section class={dropping ? 'empty is-lit' : 'empty'}>
      <svg class="empty-hearth" viewBox="0 0 320 236" aria-hidden="true">
        <path class="hearth-opening" d="M60 226V130a100 100 0 0 1 200 0V226Z" />
        {/* One dash per tile; the dash gap is the grout. */}
        <path class="hearth-tiles" d="M45 226V130a115 115 0 0 1 230 0V226" pathLength={21} />
        <g class="hearth-flame">
          <path fill="var(--ember)" d="M160 208C128 208 111 193 111 170C111 151 125 144 124 122C135 130 140 141 139 153C149 139 143 114 163 88C163 110 184 122 184 147C189 141 191 134 189 125C202 137 209 152 209 170C209 193 192 208 160 208Z" />
          <path fill="#f7954c" d="M160 208C138 208 126 197 126 180C126 167 136 162 136 147C144 153 148 161 147 170C156 158 151 140 164 122C164 140 179 149 179 167C183 163 184 159 183 154C191 162 195 171 195 181C195 198 182 208 160 208Z" />
          <path fill="#fbd795" d="M160 208C147 208 140 201 140 190C140 178 153 173 156 156C166 166 180 176 180 190C180 201 173 208 160 208Z" />
        </g>
        <g class="hearth-log">
          <path d="M216 204H104a6 9 0 0 0 0 18H216Z" />
          <path class="hearth-bark" d="M114 210H146M166 216H198M128 216H142M182 210H192" />
          <ellipse class="hearth-cut" cx="216" cy="213" rx="5.5" ry="9" />
          <ellipse class="hearth-ring" cx="216" cy="213" rx="2.5" ry="4.5" />
        </g>
        <path class="hearth-slab" d="M10 230H310" />
      </svg>
      <h2>
        {dropping === 'link' ? 'Drop to add a bookmark' : dropping === 'file' ? 'Drop to import your backup' : 'Save your first site'}
      </h2>
      <p>Drag in a link or a hearth.json backup, or start with a button. Your bookmarks stay in this browser.</p>
      <div class="button-row">
        <button type="button" class="solid-button" onClick={onAdd}>Add bookmark</button>
        <button type="button" class="quiet-button" onClick={onImport}>Import a backup</button>
      </div>
    </section>
  );
}
