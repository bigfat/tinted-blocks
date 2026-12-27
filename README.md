# Tinted Blocks

Color a whole passage, mark a phrase, or tint a table cell in Obsidian. Your notes stay in Markdown, and the colors work offline.

[Install Tinted Blocks](https://community.obsidian.md/plugins/tinted-blocks) · [Watch the 12-second demo](./screenshot/tinted-blocks.mp4) · [Report a problem](https://github.com/bigfat/tinted-blocks/issues)

![In Live Preview, two lines become a teal block. A phrase containing bold and italic text gets a yellow highlight.](./screenshot/tinted-blocks.gif)

**The demo uses custom shortcuts.** To set them up, go to **Settings → Hotkeys** and search for **Tinted Blocks**.

## Recent updates

Table colors update as you type in Live Preview. Start a cell with `:r:` to turn it red. Continue typing to hide the marker, or move the cursor back to the start to edit it. Version 0.6.7 uses Obsidian’s built-in helper to render table markers. [See all changes](https://github.com/bigfat/tinted-blocks/blob/main/CHANGELOG.md)

## Try it in your note

1. Select one or more lines, right-click, and choose **Tint block**.
2. Type `teal` immediately after the opening `/--` to change the color.
3. Select a few words and choose **Highlight text**. Move the cursor away to hide the markers in Live Preview.

Both commands are also in the command palette. A single undo reverses the entire command.

## Suggested hotkeys

No hotkeys are assigned by default. Select the plus button next to each command and press the keys you want to use.

| Command | macOS | Windows / Linux |
| --- | --- | --- |
| Tint block | `⌘ ⇧ '` | `Ctrl + Shift + '` |
| Highlight text | `⌘ ⇧ B` or `⌘ ⇧ H` | `Ctrl + Shift + B` or `Ctrl + Shift + H` |

Choose another combination if a shortcut is already in use. If you used the built-in shortcuts in 0.6.0, assign them manually in each vault.

## Markup reference

### Color a block

Put each marker on its own line. Use a CSS color name or a hex color such as `#008080`. Keep the color next to the opening marker. A bare `/--` or an invalid color uses the default from settings.

```md
/--teal
Start with the morning sun.
Give the herbs six hours of light.
--/
```

Blocks can include paragraphs, lists, quotes and dividers. Use the fold arrow to collapse a long block. Nested blocks are not supported.

### Split or shorten a block

Place the cursor on a line inside a block and run **Tint block**. Only that line loses its background. The parts above and below keep the original color. At either end, the block simply gets shorter.

To split a block without removing color from any text, insert a blank line and run **Tint block** on it. Run the command again on the gap to join matching colors. With a selection, each touched line switches between tinted and plain. A selection ending at the start of the next line leaves that line alone.

### Highlight a phrase

```md
Plant ::**basil** and *mint*:: in separate pots.
Water ::b:before noon:: and check ::r:dry soil:: first.
```

The default highlight is yellow. Add a one-letter color code followed by a colon for a different color. Highlights stay on one line. Selecting several lines with **Highlight text** marks each nonempty line separately.

| Color | Inline text | Table cell |
| --- | --- | --- |
| Yellow | `::text::` or `::y:text::` | `:y: text` |
| Red | `::r:text::` | `:r: text` |
| Green | `::g:text::` | `:g: text` |
| Blue | `::b:text::` | `:b: text` |
| Cyan | `::c:text::` | `:c: text` |
| Magenta | `::m:text::` | `:m: text` |
| Gray | — | `:a: text` |

### Tint a table cell

Start a cell with a color code. This colors the full cell, including its empty space.

```md
| Plant | Next step |
| --- | --- |
| Basil | :g: Ready to plant |
| Mint | :b: Add water |
```

In Live Preview, change the code to recolor the cell or delete it to remove the tint. Table tinting is experimental. It depends on how Obsidian renders tables. Switch to Source mode to see and edit the literal markers.

## Settings and compatibility

In **Settings → Tinted Blocks**, turn the three features on or off independently, change the default block color, or choose custom markers. Changing a marker affects how existing notes are displayed. It does not rewrite your files.

In Live Preview, place the cursor inside a highlight or block to reveal its markers. Reading View hides matched markers. With the plugin disabled, the original text and markers remain in your notes.

No account, network requests, or external services are required by the plugin.

## Development

Use Node.js 24 LTS and npm. Run `npm ci`, then `npm run dev` to watch for changes. Run `npm test`, `npm run lint`, and `npm run build` before submitting changes. The production build writes `main.js`. Install it alongside `manifest.json` and `styles.css` in a test vault.

[Development log](./DEV_LOG.md) · [Releases](https://github.com/bigfat/tinted-blocks/releases) · [MIT license](./LICENSE)
