# Hearth

A quiet, fast, personal new-tab page. Search the web or open a saved site in a
few keystrokes.

Built with Preact, TypeScript, Vite and plain CSS. About 23 kB of JS and CSS
(gzipped) plus one self-hosted font. Nothing is sent anywhere except the
favicon lookups for public sites.

## Using it

- **Search box** (focused on load, `/` to refocus)
  - `!gh preact` searches with a shortcut
  - `!gh` opens the shortcut's site; `!g` lists matching shortcuts (`Tab` completes)
  - `github.com` or `localhost:3000` opens the address
  - anything else lists matching bookmarks, then a web search
  - `Enter` opens, `Ctrl`/`Cmd`+`Enter` opens in a new tab, `Shift`+`Enter` always searches the web, `Esc` clears
- **Bookmarks** are grouped into sections. Hover a tile and use the pencil to edit or delete it. Deleting can be undone.
  - Drag a tile to reorder it, or drop it on a section tab to move it there. Drag section tabs to reorder sections.
  - Drag a link from another page onto Hearth to add it. Drop it on a section to file it there.
  - Right-click a tile (open in new tab, copy link, edit, delete) or a section tab (add, rename, delete). The menu key or `Shift`+`F10` works too.
- **Settings** choose the web search engine, turn built-in shortcuts on or off, add your own shortcuts, and export or import a backup.

## Data

Everything lives in the browser's `localStorage`. Export a `hearth.json`
backup from Settings; importing a file replaces what's there (with Undo).

```json
{
  "hearth": 1,
  "bookmarks": [
    {
      "title": "GitHub",
      "url": "https://github.com/",
      "section": "Work",
      "bangs": [{ "trigger": "gh", "query": "https://github.com/search?q=%s" }],
      "note": "Repos and reviews",
      "tags": ["code"]
    }
  ],
  "settings": {
    "engine": "duckduckgo",
    "disabledBangs": [],
    "customBangs": [{ "trigger": "docs", "label": "Docs", "query": "https://docs.example.com/?q=%s" }]
  }
}
```

| Field | Required | Meaning |
| --- | --- | --- |
| `title`, `url`, `section` | yes | Name, `http(s)` address, and the section it's shown in |
| `bangs` | no | Shortcuts. `!trigger` opens the site; with a `query` containing `%s`, `!trigger text` searches it |
| `note` | no | Shown under the title (falls back to the domain) |
| `tags` | no | Extra words for search |

A plain JSON list of bookmarks is also accepted on import. Unknown fields are
rejected with a message that names the bookmark and field.

If stored data ever can't be read, Hearth starts empty, keeps the original
under `hearth-unreadable`, and offers it as a download. It is never wiped.

## Development

```bash
pnpm install
pnpm dev        # dev server
pnpm test       # unit tests (node:test)
pnpm build      # typecheck + production build in dist/
```

Design decisions live in [DESIGN.md](DESIGN.md).
