# What's new in Tinted Blocks

## 0.6.7 · 2026-12-27

### Table marker maintenance

Tinted Blocks now uses Obsidian’s built-in `createSpan` helper to hide color codes in rendered table cells. Table colors and cursor behavior work as in 0.6.6. Your notes, settings and hotkeys need no changes.

## 0.6.6 · 2026-12-19

### Table colors update as you type

- In Live Preview, type `:r:` at the start of a table cell to turn it red immediately. Change or delete the code to update the background without reloading the note. This works in headers too.
- The code stays hidden while you edit the rest of the cell or move to another cell. Move the cursor back to the code to reveal it.

## 0.6.5 · 2026-12-16

- Settings now check the Obsidian version before refreshing dependent controls. Older versions keep the original settings layout and fallback colors.
- Coming from 0.6.3? Run **Tint block** on a blank line inside a block to split it without losing its color. Run it again to rejoin the two halves. Undo now removes both markers together.
- To use the demo shortcuts, search for **Tinted Blocks** in **Settings → Hotkeys** and assign them manually.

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
