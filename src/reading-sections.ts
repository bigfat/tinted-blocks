import type { TintedBlocksSettings } from './settings';

const fragments = new WeakMap<HTMLElement, HTMLElement[]>();

export function sectionsOf(section: HTMLElement) {
    return fragments.get(section) ?? [section];
}

// A single rendered paragraph may contain the end of a tint, ordinary text
// and the start of another tint. Split at those boundaries, keeping existing
// formatted nodes and event handlers. No blank lines are added to the note.
export function splitParagraph(section: HTMLElement, settings: TintedBlocksSettings) {
    const p = section.firstElementChild;
    if (!p || p.tagName !== 'P') return;
    const { blockStartMarker: start, blockEndMarker: end } = settings;
    const text = p.textContent ?? '';
    if (!text.includes(start) && !text.includes(end)) return;

    const nodes = Array.from(p.childNodes);
    const breaks: number[] = [];
    for (let i = 0; i < nodes.length; i++) {
        const node = nodes[i]!;
        if (node.nodeName !== 'BR') continue;
        const next = nodes[i + 1];
        const prev = nodes[i - 1];
        const opens = next?.nodeType === Node.TEXT_NODE && next.textContent?.replace(/^\n/, '').startsWith(start);
        const closes = prev?.nodeType === Node.TEXT_NODE && prev.textContent?.trim() === end &&
            (i === 1 || nodes[i - 2]?.nodeName === 'BR');
        if (opens || closes) breaks.push(i);
    }
    if (!breaks.length) return;

    const original = new Map<Text, string>();
    const parts: HTMLElement[] = [];
    let begin = 0;
    for (const limit of [...breaks, nodes.length]) {
        const part = createDiv({ cls: 'tinted-block-fragment' });
        const paragraph = p.cloneNode(false) as HTMLElement;
        paragraph.removeAttribute('id');
        const first = nodes[begin];
        if (first?.nodeType === Node.TEXT_NODE && first.textContent?.startsWith('\n')) {
            original.set(first as Text, first.textContent);
            first.textContent = first.textContent.slice(1);
        }
        for (let j = begin; j < limit; j++) paragraph.append(nodes[j]!);
        part.append(paragraph);
        parts.push(part);
        begin = limit + 1;
    }
    fragments.set(section, parts);
    p.replaceWith(...parts);
    return () => {
        if (fragments.get(section) !== parts) return;
        fragments.delete(section);
        if (parts[0]?.parentElement !== section) return;
        for (const [node, value] of original) node.data = value;
        p.replaceChildren(...nodes);
        parts[0].replaceWith(p);
        for (const part of parts.slice(1)) part.remove();
    };
}
