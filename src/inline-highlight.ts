import { editorLivePreviewField } from 'obsidian';
import { RangeSetBuilder } from '@codemirror/state';
import { Decoration, type DecorationSet, EditorView, ViewPlugin, type ViewUpdate } from '@codemirror/view';
import { syntaxTree } from '@codemirror/language';
import { highlights } from './syntax';

export function createInlineHighlighter(marker: string) {
    function decorate(view: EditorView) {
        const { state } = view;
        const builder = new RangeSetBuilder<Decoration>();
        const live = state.field(editorLivePreviewField, false) ?? view.dom.closest('.is-live-preview');
        const tree = syntaxTree(state);
        const head = state.selection.main.head;
        let lastLine = 0;
        for (const { from, to } of view.visibleRanges) {
            const first = Math.max(lastLine + 1, state.doc.lineAt(from).number);
            lastLine = state.doc.lineAt(to).number;
            for (let i = first; i <= lastLine; i++) {
                const line = state.doc.line(i);
                if (!line.text.includes(marker)) continue;
                for (const match of highlights(line.text, marker)) {
                    const a = line.from + match.from, b = line.from + match.to;
                    const start = line.from + match.start, end = line.from + match.end;
                    if ([a + 1, b - 1].some(pos => /code|math/i.test(tree.resolveInner(pos, -1).name))) continue;
                    const show = !live || (head >= a && head <= b);
                    const color = ' tinted-inline-' + match.color;
                    const delimiter = (edge: string) => show
                        ? Decoration.mark({ class: 'tinted-inline-marker tinted-inline-' + edge + color })
                        : Decoration.replace({});
                    builder.add(a, start, delimiter('start'));
                    builder.add(start, end, Decoration.mark({
                        class: (show ? 'tinted-inline-content' : 'tinted-inline') + color
                    }));
                    builder.add(end, b, delimiter('end'));
                }
            }
        }
        return builder.finish();
    }
    return ViewPlugin.fromClass(class {
        decorations: DecorationSet;
        constructor(view: EditorView) {
            this.decorations = decorate(view);
        }
        update(update: ViewUpdate) {
            if (update.docChanged || update.viewportChanged || update.selectionSet ||
                syntaxTree(update.startState) !== syntaxTree(update.state) || update.transactions.some(tr => tr.reconfigured)) {
                this.decorations = decorate(update.view);
            }
        }
    }, {
        // Keep bold and italic syntax inside one highlight wherever supported.
        provide: extension => (EditorView.outerDecorations ?? EditorView.decorations).of(
            view => view.plugin(extension)?.decorations ?? Decoration.none
        )
    });
}

// Keep the original Markdown elements (including links and their handlers).
// Find pairs across adjacent text nodes, then edit from right to left so
// earlier offsets stay valid. Never match across code, paragraphs or breaks.
export function processInlineHighlight(root: HTMLElement, marker: string) {
    if (!marker || !root.textContent?.includes(marker)) return;
    const parts: { node: Text; offset: number }[] = [];
    let text = '';
    function flush() {
        if (!parts.length) return;
        const matches = Array.from(highlights(text, marker));
        let index = parts.length - 1;
        for (const m of matches.reverse()) {
            while (index > 0 && parts[index]!.offset >= m.to) index--;
            for (let i = index; i >= 0; i--) {
                const { node, offset } = parts[i]!;
                const from = Math.max(0, m.from - offset);
                const to = Math.min(node.length, m.to - offset);
                if (to <= from) break;
                const start = Math.max(from, m.start - offset);
                const end = Math.min(to, m.end - offset);
                if (end > start) {
                    const span = createSpan({ cls: 'tinted-inline tinted-inline-' + m.color });
                    if (offset > m.start) span.addClass('tinted-continued');
                    if (offset + node.length < m.end) span.addClass('tinted-continues');
                    span.textContent = node.data.slice(start, end);
                    node.splitText(to);
                    node.deleteData(from, to - from);
                    node.after(span);
                } else {
                    node.deleteData(from, to - from);
                }
                if (offset <= m.from) break;
            }
        }
        parts.length = 0;
        text = '';
    }
    function visit(node: Node) {
        if (node.nodeType === Node.TEXT_NODE) {
            const value = node.textContent ?? '';
            if (value) {
                parts.push({ node: node as Text, offset: text.length });
                text += value;
            }
            return;
        }
        if (node.nodeType !== Node.ELEMENT_NODE) return;
        const el = node as Element;
        if (el.matches('pre, code, br, script, style, .math, .tinted-inline, .internal-embed')) {
            flush();
            return;
        }
        const boundary = el.matches('p, div, li, td, th, h1, h2, h3, h4, h5, h6, blockquote');
        if (boundary) flush();
        for (const child of Array.from(el.childNodes)) visit(child);
        if (boundary) flush();
    }
    visit(root);
    flush();
}
