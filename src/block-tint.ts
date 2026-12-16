import { foldService } from '@codemirror/language';
import { RangeSetBuilder, StateField, type Text, type Transaction } from '@codemirror/state';
import { Decoration, type DecorationSet, type EditorView, ViewPlugin, type ViewUpdate } from '@codemirror/view';
import type { TintedBlocksSettings } from './settings';
import { scanBlocks, type Block } from './syntax';

function* lines(doc: Text) {
    const cursor = doc.iterLines();
    while (!cursor.next().done) yield cursor.value;
}

// Find the first block intersecting the viewport, even when its header is offscreen.
function firstVisible(blocks: Block[], line: number) {
    let lo = 0, hi = blocks.length;
    while (lo < hi) {
        const mid = (lo + hi) >>> 1;
        if (blocks[mid]!.last < line) lo = mid + 1;
        else hi = mid;
    }
    return lo;
}

function decorate(view: EditorView, blocks: Block[]): DecorationSet {
    const builder = new RangeSetBuilder<Decoration>();
    const { doc, selection } = view.state;
    const head = doc.lineAt(selection.main.head).number;
    let previous = 0;
    for (const range of view.visibleRanges) {
        const first = Math.max(previous + 1, doc.lineAt(range.from).number);
        const last = doc.lineAt(range.to).number;
        for (let i = firstVisible(blocks, first); i < blocks.length; i++) {
            const block = blocks[i]!;
            if (block.first > last) break;
            const active = head >= block.first && head <= block.last;
            for (let n = Math.max(first, block.first); n <= Math.min(last, block.last); n++) {
                const pos = doc.line(n).from;
                const edge = n === block.first ? ' tinted-block-start' : n === block.last ? ' tinted-block-end' : '';
                builder.add(pos, pos, Decoration.line({
                    attributes: {
                        class: 'tinted-block' + edge + (active ? ' tinted-block-active' : ''),
                        style: '--tint-color: ' + block.color
                    }
                }));
            }
        }
        previous = last;
    }
    return builder.finish();
}

// The index stores line numbers, not character offsets. Typing in ordinary
// prose cannot move a boundary unless it changes line count or marker syntax.
export function affectsBlocks(tr: Transaction, settings: TintedBlocksSettings) {
    if (!tr.docChanged) return false;
    if (tr.startState.doc.lines !== tr.newDoc.lines) return true;
    const boundary = (text: string) => text.startsWith(settings.blockStartMarker) ||
        text.startsWith(settings.blockEndMarker) || /^ {0,3}(`{3}|~{3})/.test(text);
    let changed = false;
    tr.changes.iterChangedRanges((fromA, toA, fromB, toB) => {
        if (changed) return;
        const before = tr.startState.doc.lineAt(fromA);
        const after = tr.newDoc.lineAt(fromB);
        changed = toA > before.to || toB > after.to || boundary(before.text) || boundary(after.text);
    });
    return changed;
}

export function createBlockTinter(settings: TintedBlocksSettings) {
    const scan = (doc: Text) => scanBlocks(lines(doc), settings.blockStartMarker,
        settings.blockEndMarker, settings.defaultColor);
    const index = StateField.define({
        create: state => scan(state.doc),
        update: (blocks: Block[], tr) => affectsBlocks(tr, settings) ? scan(tr.newDoc) : blocks
    });
    return [
        index,
        foldService.of((state, from) => {
            const line = state.doc.lineAt(from);
            const blocks = state.field(index);
            const block = blocks[firstVisible(blocks, line.number)];
            if (!block || line.number !== block.first + 1 || line.number >= block.last) return null;
            return { from: line.to, to: state.doc.line(block.last).to };
        }),
        ViewPlugin.fromClass(class {
            decorations: DecorationSet;
            constructor(view: EditorView) {
                this.decorations = decorate(view, view.state.field(index));
            }
            update(update: ViewUpdate) {
                const movedLine = update.selectionSet &&
                    update.startState.doc.lineAt(update.startState.selection.main.head).number !==
                    update.state.doc.lineAt(update.state.selection.main.head).number;
                if (update.docChanged || update.viewportChanged || movedLine) {
                    this.decorations = decorate(update.view, update.state.field(index));
                }
            }
        }, { decorations: value => value.decorations })
    ];
}
