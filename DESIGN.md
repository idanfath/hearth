# Hearth design

Hearth is a personal new tab. Search should be ready on load and the first
saved site should be in reach even with dozens of sections.

## The bookmark catalog

Keep the fireplace arch and ember mark. The search field echoes the arch
with taller top corners. Use charcoal surfaces, ivory controls and brass for
the current section, keyboard focus and shortcuts. Site icons carry the
color. An initial reserves space while the favicon loads and stays visible
if the request fails.

The palette lives in `src/style.css`. Atkinson Hyperlegible Next is
self-hosted. Use regular weight for notes, medium for titles and semibold
for controls. Section counts use tabular figures.

## Layout

- The sticky header aligns the brand with the section index and search
  with the catalog. Add bookmark and Settings stay together.
- The section index stays in view as the collection scrolls. Its rows are
  36px high and show live counts. Drag sections vertically to reorder.
  Drop a bookmark on a section to move it.
- Grid shows the note under the title, falling back to the domain when
  there is no note. All sections use the same tile
  width, even with one bookmark. Settings caps the columns, 3 by default. List shows notes and tags for every
  bookmark. The view preference is local to the browser.
- At 800px and below, search gets its own row and the index folds into a
  single control. Edit is in the right-click
  menu; only touch screens show an edit button on each bookmark.
- Search results open over the collection to preserve scroll position.
  Slash focuses search, arrows move through results, Enter opens and
  Escape clears.

- Dragging previews the result: neighbors slide aside and a dashed slot marks
  where the tile lands. Leaving the lists or pressing Escape puts it back.
- The empty page is a tiled hearth with a low fire. Dragging in a link or
  backup flares the fire and changes the heading to say what a drop does.

## Performance

Keep JavaScript and CSS below 30 kB combined gzip. Use inline SVG controls,
lazy favicons with letter fallbacks and local font subsets. No startup
animation. Limit motion to short feedback and honor reduced motion.
