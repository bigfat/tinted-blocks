import { editorLivePreviewField } from 'obsidian';
import { Decoration, type DecorationSet, type EditorView, ViewPlugin, type ViewUpdate } from '@codemirror/view';
import { RangeSetBuilder } from '@codemirror/state';
import { colorName } from './syntax';

const marker = /^(\s*):([rgbycma]):/;

function clearCell(cell: HTMLElement) {
    const previous = cell.dataset.tintedCell;
    if (previous) {
        cell.removeClass('tinted-cell-' + previous);
        delete cell.dataset.tintedCell;
    }
    const span = cell.querySelector('.tinted-cell-marker-wrapper');
    if (span) {
        const parent = span.parentNode;
        span.replaceWith(span.textContent ?? '');
        parent?.normalize();
    }
}

export function processTableTinting(element: HTMLElement) {
    for (const cell of Array.from(element.querySelectorAll<HTMLElement>('table th, table td'))) {
        const content = cell.querySelector('.table-cell-wrapper') ?? cell;
        // Active cells have their own CodeMirror instance. Never edit its DOM.
        if (content.querySelector('.cm-content')) continue;
        const node = content.ownerDocument.createTreeWalker(content, NodeFilter.SHOW_TEXT).nextNode();
        const match = node?.textContent?.match(marker);
        if (!match?.[2] || !node || node.parentElement?.closest('code,pre')) {
            if (cell.dataset.tintedCell) clearCell(cell);
            continue;
        }
        const color = colorName(match[2]);
        if (cell.dataset.tintedCell !== color) {
            if (cell.dataset.tintedCell) cell.removeClass('tinted-cell-' + cell.dataset.tintedCell);
            cell.dataset.tintedCell = color;
            cell.addClass('tinted-cell-' + color);
        }
        if (!node.parentElement?.hasClass('tinted-cell-marker-wrapper')) {
            const text = node as Text;
            text.splitText(match[0].length);
            const span = createSpan({ cls: 'tinted-cell-marker-wrapper' });
            text.before(span);
            span.append(text);
        }
    }
}

function cellDecorations(view: EditorView) {
    const builder = new RangeSetBuilder<Decoration>();
    const { state } = view;
    const live = state.field(editorLivePreviewField, false) ?? view.dom.closest('.is-live-preview');
    const nested = view.dom.closest('td, th');
    // In Live Preview only a cell editor may hide a prefix. A plain line
    // starting with :r: or containing a pipe must remain untouched.
    if (live && !nested) return Decoration.none;
    for (const range of view.visibleRanges) {
        const text = state.doc.sliceString(range.from, range.to);
        const re = nested ? /^([ \t]*)(:[rgbycma]:)/g : /\|([ \t]*)(:[rgbycma]:)/g;
        for (const match of text.matchAll(re)) {
            const end = range.from + match.index + match[0].length;
            const from = end - 3;
            const show = !live || (state.selection.main.head >= from && state.selection.main.head <= end);
            builder.add(from, end, show ? Decoration.mark({ class: 'tinted-cell-marker-visible' }) : Decoration.replace({}));
        }
    }
    return builder.finish();
}

export function createTableTintPlugin() {
    return ViewPlugin.fromClass(class {
        decorations: DecorationSet;
        private frame?: number;
        private win: Window;
        constructor(private view: EditorView) {
            this.win = view.contentDOM.ownerDocument.defaultView ?? window;
            this.decorations = cellDecorations(view);
            this.schedule();
        }

        update(update: ViewUpdate) {
            const layout = update.docChanged || update.viewportChanged || update.transactions.some(tr => tr.reconfigured);
            if (layout || (update.selectionSet && this.view.dom.closest('td, th'))) {
                this.decorations = cellDecorations(update.view);
            }
            if (layout) this.schedule();
        }

        schedule() {
            if (this.frame !== undefined || this.view.dom.closest('td, th')) return;
            this.frame = this.win.requestAnimationFrame(() => {
                this.frame = undefined;
                processTableTinting(this.view.contentDOM);
            });
        }

        destroy() {
            if (this.frame !== undefined) this.win.cancelAnimationFrame(this.frame);
            this.view.contentDOM.querySelectorAll<HTMLElement>('[data-tinted-cell]').forEach(clearCell);
        }
    }, { decorations: value => value.decorations });
}
