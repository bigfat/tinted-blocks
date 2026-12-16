# What's new in Tinted Blocks

## 0.6.4 · 2026-12-16

### Split a block without losing its color

Insert a blank line inside a tinted block and run **Tint block** on that line. The two halves keep their original color. Run the command on the gap again to join matching blocks.

- **Remove color from one line.** Place the cursor on that line and run **Tint block**. At the first or last line, this shortens the block.
- **Toggle a selection.** Each selected line switches between plain and tinted. Lines outside the selection keep their colors.
- **Undo once.** Both markers are restored or removed together, even across multiple lines.

### More fixes

- Bold and italic text no longer adds extra gaps inside a highlight. Selecting text within a colored highlight and running **Highlight text** removes the whole highlight.
- Reading View keeps split blocks separate, preserves code examples and handles emphasis across highlights.
- Cursor movement and ordinary typing reuse the block index in long notes.

### Set up hotkeys

Hotkeys are optional and unassigned by default. In **Settings → Hotkeys**, search for **Tinted Blocks**. Try **Cmd/Ctrl + Shift + '** for **Tint block** and **Cmd/Ctrl + Shift + B** or **Cmd/Ctrl + Shift + H** for **Highlight text**. Pick another combination if it is already in use.

[Watch the 12-second demo](https://github.com/bigfat/tinted-blocks#tinted-blocks)

## 0.6.3 · 2026-12-16

- First version listed in the Obsidian community directory.
- Improved pop-out window support and handling of empty highlight markers.
- Requires Obsidian 1.0.0 or later for the color picker.
