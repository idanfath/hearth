# Hearth

A keyboard-first new-tab page for your bookmarks and web searches. Organize
links into sections, find them by title or tag, and use shortcuts like
`!gh preact` to search GitHub from the same box.

[Open Hearth](https://hearth.zidanbox.com)

## Search and navigate

The search box is focused when Hearth opens. Press `/` to return to it.

| Type | Result |
| --- | --- |
| `!gh preact` | Search GitHub for Preact |
| `!gh` | Open GitHub |
| `!g` | Find matching shortcuts. Press `Tab` to complete one |
| `github.com` or `localhost:3000` | Open an address directly |
| `project notes` | Find matching bookmarks or search the web |

Use the arrow keys to move through results and `Enter` to open one.
`Ctrl`/`Cmd` + `Enter` opens it in a new tab. `Shift` + `Enter` sends
your input to the selected search engine. `Esc` clears the input.

## Organize bookmarks

- Grid shows the note or, if empty, the domain. List shows full notes and tags. Hearth
  remembers your view in this browser. Select a section heading to open it.
- Drag bookmarks, section headings and section tabs to reorder them. Drop a bookmark on a
  section tab to move it there.
- Drag a link from another page into Hearth to add it. Drop it on a section
  tab to put it in that section.
- Right-click a bookmark or section to edit it and for more actions. With keyboard focus
  on the item, use the Menu key or `Shift` + `F10`. Deletions can be undone.
- In **Settings**, choose a search engine and the number of grid columns, disable built-in shortcuts, or add
  your own.

## Storage and backups

Hearth stores bookmarks and settings in your browser. It has no account or
backend. Public hostnames are sent to Google's favicon service to fetch icons.
For private hosts, Hearth requests the favicon directly from the host.

Use **Settings** and select **Backup** to export a `hearth.json` backup or import one. You can
also drop a backup file anywhere on the page. Importing a
backup replaces your current data, with an option to undo. Hearth also
accepts a plain JSON array of bookmarks.

<details>
<summary>Backup format and bookmark fields</summary>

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
    "columns": 3,
    "disabledBangs": [],
    "customBangs": [{ "trigger": "docs", "label": "Docs", "query": "https://docs.example.com/?q=%s" }]
  }
}
```

Each bookmark needs a `title`, an HTTP(S) `url`, and a `section`. A
`note` appears below the title, and `tags` help you find the bookmark.
A `bangs` entry lets `!trigger` open the site. Add a `query` URL with a
`%s` placeholder to search the site with `!trigger text`. Import errors
identify invalid fields.

If browser data can't be read, Hearth starts empty and tries to keep the
original under `hearth-unreadable` so you can download it.

</details>

## Development

Built with Preact, TypeScript, Vite, and plain CSS.

```sh
pnpm install
pnpm dev
pnpm test
pnpm build
```

The production build is in `dist/`. See [DESIGN.md](DESIGN.md) for the
design decisions.
