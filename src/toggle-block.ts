import type { Editor, EditorChange, EditorPosition } from 'obsidian';
import type { TintedBlocksSettings } from './settings';
import { blockRanges } from './syntax';

interface Tint {
    header: string;
    footer: string;
}

interface Row {
    line: number;
    tint?: Tint;
    selected: boolean;
}

function* lines(editor: Editor) {
    const count = editor.lineCount();
    for (let i = 0; i < count; i++) yield editor.getLine(i);
}

// Rejoin a gap cut out of a block, or extend a block at either end.
// Distinct colors on either side leave no single color to inherit.
function fillGap(rows: Row[], begin: number, end: number, fallback: Tint) {
    const left = rows[begin - 1]?.tint;
    const right = rows[end]?.tint;
    const fill = left && right && left.header !== right.header ? fallback : left ?? right ?? fallback;
    for (let i = begin; i < end; i++) rows[i]!.tint = fill;
    if (left && right && left.header === right.header) {
        for (let i = end; rows[i]?.tint === right; i++) rows[i]!.tint = left;
    }
}

export function toggleBlockTint(editor: Editor, settings: TintedBlocksSettings) {
    const { blockStartMarker: start, blockEndMarker: end } = settings;
    const from = editor.getCursor('from');
    const to = editor.getCursor('to');
    const endsAtNextLine = to.ch === 0 && to.line > from.line;
    let first = from.line;
    let last = to.line - Number(endsAtNextLine);
    const blocks = [];
    // Include the adjacent blocks for a second toggle on a newly created gap.
    // Keep the exact original markers, including custom colors and casing.
    for (const block of blockRanges(lines(editor), start, end)) {
        const top = block.first - 1, bottom = block.last - 1;
        if (top > last + 1) break;
        if (bottom < first - 1 || bottom === top + 1) continue;
        if (first === last && (first === top || first === bottom)) {
            first = top + 1;
            last = bottom - 1;
        }
        blocks.push({ ...block, top, bottom });
    }

    const low = Math.min(first, blocks[0]?.top ?? first);
    const high = Math.max(last, blocks[blocks.length - 1]?.bottom ?? last);
    const rows: Row[] = [];
    let index = 0;
    for (let line = low; line <= high; line++) {
        const block = blocks[index];
        if (line === block?.top) continue;
        if (line === block?.bottom) {
            index++;
            continue;
        }
        const tint = block && line > block.top ? block : undefined;
        rows.push({ line, tint, selected: line >= first && line <= last });
    }

    // Clear selected tinted rows first. Only previously plain rows gain color.
    const added = rows.map(row => row.selected && !row.tint);
    for (const row of rows) if (row.selected) row.tint = undefined;
    for (let i = 0; i < rows.length;) {
        if (!added[i]) { i++; continue; }
        const begin = i;
        while (added[i]) i++;
        fillGap(rows, begin, i, { header: start, footer: end });
    }

    // Edit only the gaps between content lines. Even a split in a long
    // block leaves the user's text and any unrelated editor ranges intact.
    const changes: EditorChange[] = [];
    const lineEnd = (line: number) => ({ line, ch: editor.getLine(line).length });
    let nextLine = low;
    let anchor: EditorPosition | undefined;
    let head: EditorPosition | undefined;
    for (let i = 0; i <= rows.length; i++) {
        const before = rows[i - 1], after = rows[i];
        const markers: string[] = [];
        if (before?.tint !== after?.tint) {
            if (before?.tint) markers.push(before.tint.footer);
            if (after?.tint) markers.push(after.tint.header);
        }
        const gapStart = before ? before.line + 1 : low;
        const gapEnd = after ? after.line : high + 1;
        if (markers.length !== gapEnd - gapStart ||
            markers.some((marker, j) => marker !== editor.getLine(gapStart + j))) {
            const parts = [...markers];
            if (before) parts.unshift('');
            if (after) parts.push('');
            changes.push({
                from: before ? lineEnd(before.line) : { line: low, ch: 0 },
                to: after ? { line: after.line, ch: 0 } : lineEnd(high),
                text: parts.join('\n')
            });
        }
        nextLine += markers.length;
        if (after?.selected) {
            anchor ??= { line: nextLine, ch: after.line === from.line ? from.ch : 0 };
            head = { line: nextLine, ch: after.line === to.line ? to.ch : lineEnd(after.line).ch };
        }
        if (after) nextLine++;
    }
    if (!changes.length || !anchor || !head) return;
    if (endsAtNextLine && (head.line + 1 < nextLine || high < editor.lineCount() - 1)) {
        head = { line: head.line + 1, ch: 0 };
    }
    editor.transaction({ changes, selection: { from: anchor, to: editor.somethingSelected() ? head : anchor } });
}
