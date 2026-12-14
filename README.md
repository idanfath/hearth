<div align="center">
  <img src="public/favicon.svg" alt="Hearth logo" width="56" height="56" />
  <h1>Hearth</h1>
  <p>
    <strong>A keyboard-first new-tab page for your bookmarks and web searches.</strong><br />
    Organize links into sections, find them by title or tag, and run <code>!shortcuts</code> from one box.
  </p>
  <p>
    <a href="https://hearth.zidanbox.com"><strong>Open Hearth</strong></a>
    &nbsp;&middot;&nbsp;
    <a href="#search-and-shortcuts">Search &amp; shortcuts</a>
    &nbsp;&middot;&nbsp;
    <a href="#organize-bookmarks">Organize</a>
    &nbsp;&middot;&nbsp;
    <a href="#storage-and-backups">Backups</a>
    &nbsp;&middot;&nbsp;
    <a href="#development">Development</a>
    &nbsp;&middot;&nbsp;
    <a href="DESIGN.md">Design</a>
  </p>
</div>

<p align="center">
  <img src="docs/screenshot.png" alt="Hearth new-tab page showing bookmarks grouped into Work, Daily, and Reading sections with keyboard shortcuts" width="100%" />
</p>

## Highlights

- **Ready on load** — The search box focuses automatically; press <kbd>/</kbd> from anywhere to jump back to it.
- **Built-in & custom `!` shortcuts** — Search GitHub (`!gh`), MDN (`!mdn`), Wikipedia (`!w`), or define your own site shortcuts.
- **Grid & List views** — Grid shows notes with domain fallback; List reveals full notes and tags. Your choice is remembered per browser.
- **Direct drag-and-drop** — Reorder bookmarks and sections with live previews, drop links from other pages to add them, or drop a `hearth.json` file to restore a backup.
- **Local-first & private** — Everything stays in your browser with no account, backend, or tracking.

## Search and shortcuts

The search box works as an omnibar for bookmarks, `!` shortcuts, direct URLs, and web searches:

| Type | Result |
| --- | --- |
| `!gh preact` | Search GitHub for Preact |
| `!gh` | Open GitHub |
| `!g` | Show matching shortcuts; press <kbd>Tab</kbd> to complete |
| `github.com` or `localhost:3000` | Open an address directly |
| `project notes` | Filter matching bookmarks or search the web |

<p align="center">
  <img src="docs/screenshot-search.png" alt="Hearth omnibar displaying shortcut completions for !g" width="100%" />
</p>

| Key | Action |
| --- | --- |
| <kbd>/</kbd> | Focus the search box |
| <kbd>↑</kbd> <kbd>↓</kbd> | Move through results |
| <kbd>Tab</kbd> | Complete a `!` shortcut |
| <kbd>Enter</kbd> | Open the selected result |
| <kbd>Ctrl</kbd> / <kbd>Cmd</kbd> + <kbd>Enter</kbd> | Open in a new tab |
| <kbd>Shift</kbd> + <kbd>Enter</kbd> | Send input directly to your search engine |
| <kbd>Esc</kbd> | Clear the input |

<details>
<summary>Built-in search engines and shortcuts</summary>

**Search engines:** DuckDuckGo (default), Google, Brave Search, Kagi, Perplexity.

**Built-in `!` shortcuts:**

| Trigger | Site | Trigger | Site |
| --- | --- | --- | --- |
| `!g` | Google | `!gh` | GitHub |
| `!ddg` | DuckDuckGo | `!npm` | npm |
| `!br` | Brave Search | `!mdn` | MDN |
| `!kagi` | Kagi | `!so` | Stack Overflow |
| `!ppx` | Perplexity | `!hn` | Hacker News |
| `!w` | Wikipedia | `!r` | Reddit |
| `!yt` | YouTube | `!maps` | Google Maps |

Built-in shortcuts can be disabled individually or overridden with custom or bookmark shortcuts in **Settings**.

</details>

## Organize bookmarks

- **Views & sections** — Switch between **Grid** (shows the note or, if empty, the domain) and **List** (shows full notes and tags). Select a section tab or heading to focus on it.
- **Drag to reorder** — Drag bookmarks, section headings, and section tabs to rearrange your collection. Drop a bookmark onto a section tab to move it there.
- **Drop links from anywhere** — Drag a link from another tab or window into Hearth to add it. Drop it on a section tab to file it directly into that section.
- **Context menu & undo** — Right-click a bookmark or section to edit, rename, or delete it. With keyboard focus on an item, press the Menu key or <kbd>Shift</kbd> + <kbd>F10</kbd>. Deletions can be undone.
- **Settings** — Choose your default search engine and Grid column cap (2–5 columns, 3 by default), toggle built-in shortcuts, or add custom ones.

## Storage and backups

Hearth stores bookmarks and settings in your browser's `localStorage` — there is no account or backend. Public hostnames are sent to Google's favicon service to fetch site icons; for private hosts, Hearth requests the favicon directly from the host.

Open **Settings → Backup** to export a `hearth.json` file or import one. You can also drop a backup file anywhere on the page. Importing replaces your current data with an option to undo, and Hearth also accepts a plain JSON array of bookmarks.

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

Each bookmark requires a `title`, an `http://` or `https://` `url`, and a `section`. A `note` appears below the title, and `tags` help you search for the bookmark. A `bangs` entry lets `!trigger` open the site, and adding a `query` URL with a `%s` placeholder lets `!trigger text` search it. Import errors pinpoint invalid fields.

If stored browser data cannot be read, Hearth starts empty and keeps the original text under `hearth-unreadable` so you can download it.

</details>

## Development

Built with Preact, TypeScript, Vite, and plain CSS.

```sh
pnpm install
pnpm dev
pnpm test
pnpm build
```

The production build outputs to `dist/`. See [DESIGN.md](DESIGN.md) for visual, layout, and performance decisions.
