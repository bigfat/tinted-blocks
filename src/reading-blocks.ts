import { MarkdownRenderChild, setIcon, type MarkdownPostProcessorContext } from 'obsidian';
import type { TintedBlocksSettings } from './settings';
import { blockColor } from './syntax';
import { sectionsOf, splitParagraph } from './reading-sections';

interface Markers {
    start?: string;
    end: boolean;
    hidden: HTMLElement[];
}

const markers = new WeakMap<HTMLElement, Markers>();

// Preserve the marker text for a subsequent render. A closing marker must
// occupy its own line, so text such as "example--/" stays visible.
function detect(section: HTMLElement, settings: TintedBlocksSettings) {
    const p = section.firstElementChild;
    if (!p || p.tagName !== 'P') return;
    const first = p.firstChild;
    const last = p.lastChild;
    const start = settings.blockStartMarker;
    const end = settings.blockEndMarker;
    const firstLine = first?.nodeType === Node.TEXT_NODE ? first.textContent?.split('\n')[0] : '';
    const lastLine = last?.nodeType === Node.TEXT_NODE ? last.textContent?.trimEnd().split('\n').pop() : '';
    const opens = firstLine?.startsWith(start);
    const closes = lastLine === end && (last === first || last?.previousSibling?.nodeName === 'BR' ||
        last?.textContent?.includes('\n'));
    if (!opens && !closes) return;
    const info: Markers = { end: !!closes, hidden: [] };
    if (opens && firstLine) info.start = blockColor(firstLine.slice(start.length), settings.defaultColor);
    function mark(node: Text, offset: number, length: number, br: ChildNode | null) {
        const part = offset ? node.splitText(offset) : node;
        if (length < part.length) part.splitText(length);
        const span = createSpan({ cls: 'tinted-reading-marker' });
        part.before(span);
        span.append(part);
        info.hidden.push(span);
        if (br?.nodeName === 'BR') info.hidden.push(br as HTMLElement);
    }
    if (closes && last) {
        const node = last as Text;
        const offset = node.data.lastIndexOf(end);
        mark(node, offset, node.length - offset, node.previousSibling);
    }
    if (opens && first && firstLine) mark(first as Text, 0, firstLine.length, first.nextSibling);
    return info;
}

function clear(section: HTMLElement) {
    section.removeClass('tinted-block-item', 'tinted-block-item-start', 'tinted-block-item-end',
        'tinted-block-hidden', 'tinted-block-collapsed-bottom');
    section.style.removeProperty('--tint-color');
    section.querySelector(':scope > .tinted-block-collapse-indicator')?.remove();
    for (const node of markers.get(section)?.hidden ?? []) node.removeClass('tinted-block-hidden');
}

function paint(items: HTMLElement[], color: string) {
    const visible = items.filter(item => {
        const info = markers.get(item);
        if (!info) return true;
        for (const node of info.hidden) node.addClass('tinted-block-hidden');
        const p = item.firstElementChild;
        const empty = p && Array.from(p.childNodes).every(node =>
            node.nodeType === Node.TEXT_NODE ? !node.textContent?.trim() : info.hidden.includes(node as HTMLElement));
        item.toggleClass('tinted-block-hidden', !!empty);
        return !empty;
    });
    const first = visible[0];
    if (!first) return;
    for (const item of visible) {
        item.addClass('tinted-block-item');
        item.style.setProperty('--tint-color', color);
    }
    first.addClass('tinted-block-item-start');
    visible[visible.length - 1]!.addClass('tinted-block-item-end');
    const button = first.createEl('button', { cls: 'tinted-block-collapse-indicator', attr: { type: 'button' } });
    const toggle = (collapsed: boolean) => {
        first.toggleClass('tinted-block-collapsed-bottom', collapsed);
        first.toggleClass('tinted-block-folded', collapsed);
        button.setAttribute('aria-expanded', String(!collapsed));
        button.setAttribute('aria-label', collapsed ? 'Expand block' : 'Collapse block');
        setIcon(button, collapsed ? 'chevron-right' : 'chevron-down');
        for (let i = 1; i < visible.length; i++) visible[i]!.toggleClass('tinted-block-hidden', collapsed);
    }
    toggle(first.hasClass('tinted-block-folded'));
    button.onclick = event => {
        event.stopPropagation();
        toggle(!first.hasClass('tinted-block-folded'));
    };
}

// Only observe direct section insertion/removal. Decorating a section's
// descendants therefore cannot trigger the observer again.
class ReadingGroup {
    private frame: number | undefined;
    private observer = new MutationObserver(() => this.schedule());
    private painted = new Set<HTMLElement>();
    count = 0;

    constructor(private container: HTMLElement, private win: Window) {
        this.observer.observe(container, { childList: true });
    }

    schedule() {
        if (this.frame !== undefined) return;
        this.frame = this.win.requestAnimationFrame(() => {
            this.frame = undefined;
            for (const item of this.painted) clear(item);
            this.painted.clear();
            let range: HTMLElement[] = [];
            let color: string | undefined;
            const children = Array.from(this.container.children) as HTMLElement[];
            for (const section of children.flatMap(sectionsOf)) {
                const info = markers.get(section);
                if (info?.start) {
                    color = info.start;
                    range = [];
                }
                if (!color) continue;
                range.push(section);
                if (info?.end) {
                    paint(range, color);
                    for (const item of range) this.painted.add(item);
                    color = undefined;
                }
            }
        });
    }

    destroy() {
        this.observer.disconnect();
        if (this.frame !== undefined) this.win.cancelAnimationFrame(this.frame);
        for (const item of this.painted) {
            clear(item);
            item.removeClass('tinted-block-folded');
        }
        this.painted.clear();
    }
}

export class ReadingBlocks {
    private groups = new Map<HTMLElement, ReadingGroup>();
    private children = new Map<HTMLElement, MarkdownRenderChild>();
    private disposed = false;

    process(section: HTMLElement, ctx: MarkdownPostProcessorContext, settings: TintedBlocksSettings) {
        if (this.disposed) return;
        // Obsidian may reuse a section and replace its paragraph without
        // replacing the section itself (for example after a plugin reload).
        if (this.children.has(section)) {
            if (section.querySelector('.tinted-reading-marker')) return;
            this.children.get(section)?.unload();
            clear(section);
        }
        const restore = splitParagraph(section, settings);
        const parts = sectionsOf(section);
        for (const part of parts) {
            const info = detect(part, settings);
            if (info) markers.set(part, info);
        }
        if (!parts.some(part => markers.has(part))) {
            restore?.();
            return;
        }
        const child = new MarkdownRenderChild(section);
        this.children.set(section, child);
        const win = section.ownerDocument.defaultView ?? window;
        let attempts = 0;
        const attach = () => {
            if (this.disposed || this.children.get(section) !== child) return;
            const container = section.parentElement;
            if (!container) {
                if (++attempts < 10) frame = win.requestAnimationFrame(attach);
                return;
            }
            const group = this.groups.get(container) ?? new ReadingGroup(container, win);
            this.groups.set(container, group);
            group.count++;
            group.schedule();
            child.register(() => {
                if (--group.count === 0) {
                    group.destroy();
                    this.groups.delete(container);
                } else if (!this.disposed) group.schedule();
            });
        };
        let frame = win.requestAnimationFrame(attach);
        child.register(() => {
            win.cancelAnimationFrame(frame);
            if (this.children.get(section) === child) this.children.delete(section);
            for (const part of parts) {
                const info = markers.get(part);
                markers.delete(part);
                for (const node of info?.hidden ?? []) {
                    node.removeClass('tinted-block-hidden');
                    if (node.hasClass('tinted-reading-marker')) node.replaceWith(...Array.from(node.childNodes));
                }
            }
            restore?.();
        });
        ctx.addChild(child);
    }

    destroy() {
        this.disposed = true;
        for (const child of this.children.values()) child.unload();
        this.children.clear();
        for (const group of this.groups.values()) group.destroy();
        this.groups.clear();
    }
}
