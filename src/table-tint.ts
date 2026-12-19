import { editorLivePreviewField } from 'obsidian';
import { Decoration, type DecorationSet, type EditorView, ViewPlugin, type ViewUpdate } from '@codemirror/view';
import { RangeSetBuilder } from '@codemirror/state';
import { cellPrefix } from './syntax';

const cells = 'td, th';
const visibleMarker = Decoration.mark({ class: 'tinted-cell-marker-visible' });
const hiddenMarker = Decoration.replace({});

function setColor(cell: HTMLElement, color?: string) {
    const previous = cell.dataset.tintedCell;
    if (previous === color) return;
    if (previous) cell.removeClass('tinted-cell-' + previous);
    if (color) {
        cell.dataset.tintedCell = color;
        cell.addClass('tinted-cell-' + color);
    } else {
        delete cell.dataset.tintedCell;
    }
}

function clearCell(cell: HTMLElement) {
    setColor(cell);
    const span = cell.querySelector('.tinted-cell-marker-wrapper');
    if (span) {
        const parent = span.parentNode;
        span.replaceWith(span.textContent ?? '');
        parent?.normalize();
    }
}

function renderCell(cell: HTMLElement) {
    // Obsidian keeps a hidden, stale preview beside the active editor.
    if (cell.querySelector('.cm-content')) return;
    const content = cell.querySelector('.table-cell-wrapper') ?? cell;
    const node = content.ownerDocument.createTreeWalker(content, NodeFilter.SHOW_TEXT).nextNode();
    const prefix = cellPrefix(node?.textContent ?? '');
    if (!prefix || !node || node.parentElement?.closest('code,pre')) {
        if (cell.dataset.tintedCell || cell.querySelector('.tinted-cell-marker-wrapper')) clearCell(cell);
        return;
    }
    setColor(cell, prefix.color);
    if (node.parentElement?.hasClass('tinted-cell-marker-wrapper')) return;
    const text = node as Text;
    text.splitText(prefix.to);
    const span = content.ownerDocument.createElement('span');
    span.className = 'tinted-cell-marker-wrapper';
    text.before(span);
    span.append(text);
}

export function processTableTinting(element: HTMLElement) {
    element.querySelectorAll<HTMLElement>('table th, table td').forEach(renderCell);
}

function cellDecorations(view: EditorView) {
    const { state } = view;
    const live = state.field(editorLivePreviewField, false) ?? view.dom.closest('.is-live-preview');
    const cell = view.dom.closest<HTMLElement>(cells);
    if (cell) {
        const prefix = cellPrefix(state.doc.line(1).text);
        setColor(cell, live ? prefix?.color : undefined);
        if (!prefix) return Decoration.none;
        const { from, to } = prefix;
        const head = state.selection.main.head;
        const show = !live || (view.hasFocus && head >= from && head <= to);
        return Decoration.set([(show ? visibleMarker : hiddenMarker).range(from, to)]);
    }
    // Keep plain text in the outer Live Preview editor untouched.
    if (live) return Decoration.none;
    const builder = new RangeSetBuilder<Decoration>();
    for (const range of view.visibleRanges) {
        const text = state.doc.sliceString(range.from, range.to);
        for (const match of text.matchAll(/\|[ \t]*:[rgbycma]:/g)) {
            const end = range.from + match.index + match[0].length;
            builder.add(end - 3, end, visibleMarker);
        }
    }
    return builder.finish();
}

// A cell can finish rendering after the parent editor's last transaction.
// Watch the rendered DOM, skipping edits inside nested CodeMirror instances.
function watchCells(view: EditorView) {
    const root = view.contentDOM;
    const win = root.ownerDocument.defaultView ?? window;
    const pending = new Set<HTMLElement>();
    let frame: number | undefined;
    const collect = (el: Element) => {
        if (el.matches(cells)) pending.add(el as HTMLElement);
        else if (el.childElementCount) el.querySelectorAll<HTMLElement>(cells).forEach(cell => pending.add(cell));
    };
    const observer = new MutationObserver(records => {
        for (const record of records) {
            const el = record.target.nodeType === Node.ELEMENT_NODE
                ? record.target as Element : record.target.parentElement;
            if (!el || el.closest('.cm-content') !== root) continue;
            const cell = el.closest<HTMLElement>(cells);
            if (cell) pending.add(cell);
            else record.addedNodes.forEach(node => {
                if (node.nodeType === Node.ELEMENT_NODE) collect(node as Element);
            });
        }
        schedule();
    });
    function observe() {
        observer.observe(root, { childList: true, characterData: true, subtree: true });
    }
    function schedule() {
        if (frame !== undefined || !pending.size) return;
        frame = win.requestAnimationFrame(() => {
            frame = undefined;
            // Don't queue another frame for our own marker wrappers.
            observer.disconnect();
            try {
                for (const cell of pending) if (root.contains(cell)) renderCell(cell);
            } finally {
                pending.clear();
                observe();
            }
        });
    }
    observe();
    collect(root);
    schedule();
    return () => {
        observer.disconnect();
        if (frame !== undefined) win.cancelAnimationFrame(frame);
        pending.clear();
        root.querySelectorAll<HTMLElement>('[data-tinted-cell], .tinted-cell-marker-wrapper')
            .forEach(el => {
                const cell = el.closest<HTMLElement>(cells);
                if (cell) clearCell(cell);
            });
    };
}

export function createTableTintPlugin() {
    return ViewPlugin.fromClass(class {
        decorations: DecorationSet;
        private stop?: () => void;
        private disposed = false;

        constructor(view: EditorView) {
            this.decorations = cellDecorations(view);
            // A nested editor is constructed before Obsidian attaches it to the cell.
            queueMicrotask(() => {
                if (!this.disposed && !view.dom.closest(cells)) this.stop = watchCells(view);
            });
        }

        update(update: ViewUpdate) {
            if (update.docChanged || update.viewportChanged || update.transactions.some(tr => tr.reconfigured)
                || ((update.selectionSet || update.focusChanged) && update.view.dom.closest(cells))) {
                this.decorations = cellDecorations(update.view);
            }
        }

        destroy() {
            this.disposed = true;
            this.stop?.();
        }
    }, { decorations: value => value.decorations });
}
