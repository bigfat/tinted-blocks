export const colors = {
    r: 'red', g: 'green', b: 'blue', y: 'yellow', c: 'cyan', m: 'magenta', a: 'gray'
} as const;

export function colorName(code: string) {
    return colors[code as keyof typeof colors] ?? 'yellow';
}

export function validColor(value: string): boolean {
    // Do not allow a marker to inject another declaration or resolve external CSS.
    return !!value && !/[;{}]|(?:var|url)\s*\(/i.test(value) && CSS.supports('color', value);
}

export function blockColor(raw: string, fallback: string) {
    return !/\s/.test(raw) && validColor(raw) ? raw : fallback;
}

export interface InlineMatch {
    from: number;
    start: number;
    end: number;
    to: number;
    color: string;
}

// Parse one line at a time. Literal search also handles regex metacharacters.
// Every iteration consumes a pair of non-empty delimiters.
export function* highlights(line: string, marker: string): Generator<InlineMatch, void> {
    if (!marker) return;
    let offset = 0;
    while (offset < line.length) {
        const from = line.indexOf(marker, offset);
        if (from < 0) return;
        const prefix = from + marker.length;
        // A single highlighted letter such as ::b:: is not a color prefix.
        const hasPrefix = /^[rgbycm]:$/.test(line.slice(prefix, prefix + 2)) &&
            (!line.startsWith(marker, prefix + 1) || line.startsWith(marker, prefix + 2));
        const code = hasPrefix ? line.charAt(prefix) : '';
        const start = prefix + (code ? 2 : 0);
        const end = line.indexOf(marker, start);
        if (end < 0) return;
        offset = end + marker.length;
        if (start < end && !line.slice(start, end).includes("\n")) yield { from, start, end, to: offset, color: colorName(code) };
    }
}

export interface Block {
    first: number;
    last: number;
    color: string;
}

// Line numbers are one-based, matching CodeMirror. Ignore examples in fenced code.
export function* blockRanges(lines: Iterable<string>, start: string, end: string) {
    let first = 0, number = 0, header = '', fence = '';
    for (const line of lines) {
        number++;
        if (fence) {
            const close = /^ {0,3}(`{3,}|~{3,})\s*$/.exec(line)?.[1];
            if (close?.startsWith(fence)) fence = '';
            continue;
        }
        const open = /^ {0,3}(`{3,}|~{3,})/.exec(line)?.[1];
        if (open) {
            fence = open;
        } else if (line.startsWith(start)) {
            first = number;
            header = line;
        } else if (first && line.trimEnd() === end) {
            yield { first, last: number, header, footer: line };
            first = 0;
        }
    }
}

export function scanBlocks(lines: Iterable<string>, start: string, end: string, fallback: string): Block[] {
    return Array.from(blockRanges(lines, start, end), ({ first, last, header }) => ({
        first, last, color: blockColor(header.slice(start.length), fallback)
    }));
}

// Only the first line of a cell owns its color. Whitespace is not part of the marker.
export function cellPrefix(line: string) {
    const match = /^[ \t]*:([rgbycma]):/.exec(line);
    if (!match?.[1]) return null;
    const to = match[0].length;
    return { from: to - 3, to, color: colorName(match[1]) };
}
