import type { Editor } from 'obsidian';
import type { TintedBlocksSettings } from './settings';

export function toggleBlockTint(editor: Editor, settings: TintedBlocksSettings) {
    const { blockStartMarker: start, blockEndMarker: end } = settings;
    const from = editor.getCursor('from');
    const to = editor.getCursor('to');
    // A selection ending at column zero excludes that line.
    const last = to.ch === 0 && to.line > from.line ? to.line - 1 : to.line;
    const lineStart = (line: number) => ({ line, ch: 0 });
    const lineEnd = (line: number) => ({ line, ch: editor.getLine(line).length });
    const closes = (line: number) => editor.getLine(line).trimEnd() === end;

    // Both marker edits must share an undo history entry. All positions in
    // the transaction refer to the original document.
    for (let top = from.line; top >= 0; top--) {
        if (top < from.line && closes(top)) break;
        if (!editor.getLine(top).startsWith(start)) continue;
        for (let bottom = top + 1; bottom < editor.lineCount(); bottom++) {
            if (editor.getLine(bottom).startsWith(start)) break;
            if (!closes(bottom)) continue;
            if (bottom < last) break;
            const atEnd = bottom === editor.lineCount() - 1;
            editor.transaction({ changes: [
                { from: lineStart(top), to: lineStart(top + 1), text: '' },
                {
                    from: atEnd && bottom > top + 1 ? lineEnd(bottom - 1) : lineStart(bottom),
                    to: atEnd ? lineEnd(bottom) : lineStart(bottom + 1),
                    text: ''
                }
            ] });
            return;
        }
        break;
    }

    editor.transaction({
        changes: [
            { from: lineStart(from.line), text: start + '\n' },
            { from: lineEnd(last), text: '\n' + end }
        ],
        selection: {
            from: { line: from.line + 1, ch: from.ch },
            to: { line: to.line + 1, ch: to.ch }
        }
    });
}
