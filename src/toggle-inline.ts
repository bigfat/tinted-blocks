import type { Editor } from 'obsidian';
import { highlights } from './syntax';

export function toggleInlineHighlight(editor: Editor, marker: string) {
    if (!marker) return;
    const selected = editor.somethingSelected();
    const cursor = editor.getCursor();
    const word = selected ? null : editor.wordAt(cursor);
    const from = word?.from ?? editor.getCursor('from');
    const to = word?.to ?? editor.getCursor('to');
    if (from.line !== to.line) {
        const lines = editor.getRange(from, to).split('\n');
        const pairs = lines.map(line => highlights(line, marker).next().value);
        const unwrap = lines.every((line, i) => !line || (pairs[i]?.from === 0 && pairs[i].to === line.length));
        const text = lines.map((line, i) => {
            if (!line) return '';
            const match = pairs[i];
            return unwrap && match ? line.slice(match.start, match.end) : marker + line + marker;
        }).join('\n');
        const last = text.slice(text.lastIndexOf('\n') + 1);
        editor.transaction({ changes: [{ from, to, text }], selection: { from, to: { line: to.line, ch: last.length } } });
        return;
    }
    const line = editor.getLine(from.line);
    const at = (ch: number) => ({ line: from.line, ch });
    for (const m of highlights(line, marker)) {
        const inside = selected ? from.ch >= m.start && to.ch <= m.end : cursor.ch >= m.start && cursor.ch <= m.end;
        const whole = from.ch === m.from && to.ch === m.to;
        if (!inside && !whole) continue;
        const offset = m.start - m.from;
        editor.transaction({
            changes: [
                { from: at(m.from), to: at(m.start), text: '' },
                { from: at(m.end), to: at(m.to), text: '' }
            ],
            selection: selected
                ? { from: at(whole ? m.from : from.ch - offset), to: at((whole ? m.end : to.ch) - offset) }
                : { from: at(cursor.ch - offset) }
        });
        return;
    }
    const text = marker + line.slice(from.ch, to.ch) + marker;
    editor.transaction({
        changes: [{ from, to, text }],
        selection: selected
            ? { from: at(from.ch + marker.length), to: at(to.ch + marker.length) }
            : { from: at(cursor.ch + marker.length) }
    });
}
