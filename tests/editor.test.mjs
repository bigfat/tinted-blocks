import assert from 'node:assert/strict';
import test from 'node:test';
import { createJiti } from 'jiti';

const load = createJiti(import.meta.url);
const { cellPrefix, highlights, scanBlocks } = load('../src/syntax.ts');
const { toggleInlineHighlight } = load('../src/toggle-inline.ts');
const { toggleBlockTint } = load('../src/toggle-block.ts');

const position = (line, ch) => ({ line, ch });

// Apply changes using original coordinates, as Editor.transaction does.
function fixture(text, from, to = from) {
    const lines = () => text.split('\n');
    const offset = p => lines().slice(0, p.line).reduce((n, line) => n + line.length + 1, p.ch);
    const editor = {
        transactions: 0,
        getValue: () => text,
        getLine: n => lines()[n],
        lineCount: () => lines().length,
        getCursor: side => side === 'from' ? from : to,
        somethingSelected: () => offset(from) !== offset(to),
        wordAt: () => null,
        getRange: (a, b) => text.slice(offset(a), offset(b)),
        transaction({ changes, selection }) {
            editor.transactions++;
            for (const change of [...changes].reverse()) {
                const a = offset(change.from), b = offset(change.to ?? change.from);
                text = text.slice(0, a) + change.text + text.slice(b);
            }
            if (selection) {
                from = selection.from;
                to = selection.to ?? from;
            }
        }
    };
    return editor;
}

test('empty delimiters, empty runs and punctuation terminate', () => {
    for (const [text, delimiter] of [['abc', ''], ['::::', '::'], ['::r:::', '::'], [':'.repeat(100000), '::']]) {
        assert.deepEqual([...highlights(text, delimiter)], []);
    }
    assert.equal([...highlights('.*r:**literal**.*', '.*')][0].color, 'red');
    assert.equal([...highlights('::a::::b::', '::')].length, 2);
});

test('block scan ignores code fences, partial closers and incomplete blocks', () => {
    const lines = ['~~~~', '/--', '--/', '~~~', '/--', '--/', '~~~~', '/--', '--/suffix', '--/', '/--'];
    assert.deepEqual(scanBlocks(lines, '/--', '--/', 'gray'), [{ first: 8, last: 10, color: 'gray' }]);
});

test('one transaction wraps or removes a block without extra blank lines', () => {
    for (const [text, end, expected] of [
        ['a\nb', position(1, 1), '/--\na\nb\n--/'],
        ['a\nb\nc', position(2, 0), '/--\na\nb\n--/\nc'],
        ['', position(0, 0), '/--\n\n--/']
    ]) {
        const editor = fixture(text, position(0, 0), end);
        const toggle = () => toggleBlockTint(editor, { blockStartMarker: '/--', blockEndMarker: '--/' });
        toggle();
        assert.equal(editor.getValue(), expected);
        assert.equal(editor.transactions, 1);
        toggle();
        assert.equal(editor.getValue(), text);
        assert.equal(editor.transactions, 2);
    }
});

test('a partial selection removes the complete colored pair atomically', () => {
    const editor = fixture('::r:hello world::', position(0, 4), position(0, 9));
    toggleInlineHighlight(editor, '::');
    assert.equal(editor.getValue(), 'hello world');
    assert.equal(editor.transactions, 1);
});

test('multiline inline toggle preserves empty lines and partial edges', () => {
    const editor = fixture('abc\n\ndef', position(0, 1), position(2, 2));
    toggleInlineHighlight(editor, '::');
    assert.equal(editor.getValue(), 'a::bc::\n\n::de::f');
    toggleInlineHighlight(editor, '::');
    assert.equal(editor.getValue(), 'abc\n\ndef');
});

test('ordinary edits reuse the index and changes to either fence invalidate it', () => {
    const { EditorState } = load('@codemirror/state');
    const { affectsBlocks } = load('../src/block-tint.ts');
    const state = EditorState.create({ doc: '/--teal\nhello\n--/\n' + 'normal\n'.repeat(10000) });
    const settings = { blockStartMarker: '/--', blockEndMarker: '--/' };
    const check = changes => affectsBlocks(state.update({ changes }), settings);
    assert.equal(check({ from: 10, insert: 'x' }), false);
    assert.equal(check({ from: 5, insert: 'x' }), true);
    assert.equal(check({ from: 14, to: 15 }), true);
    assert.equal(check({ from: 10, insert: '\n' }), true);
    assert.equal(check({ from: 8, insert: '```' }), true);
    assert.equal(check({ from: 8, insert: '/--' }), true);
    assert.equal(check({ from: 8, to: 14, insert: 'x\n' }), true);
});

const blockSettings = { blockStartMarker: '/--', blockEndMarker: '--/' };

test('splitting at a line or blank keeps the color, caret and exact text on repeat', () => {
    for (const middle of ['Middle', '', '  ', '**bold**']) {
        const input = '/--#aBc\nFirst\n' + middle + '\nLast\n--/';
        const ch = Math.min(2, middle.length);
        const editor = fixture(input, position(2, ch));
        toggleBlockTint(editor, blockSettings);
        assert.equal(editor.getValue(), '/--#aBc\nFirst\n--/\n' + middle + '\n/--#aBc\nLast\n--/');
        assert.deepEqual(editor.getCursor('from'), position(3, ch));
        assert.equal(editor.transactions, 1);
        toggleBlockTint(editor, blockSettings);
        assert.equal(editor.getValue(), input);
        assert.deepEqual(editor.getCursor('from'), position(2, ch));
    }
});

test('removing the first, last or only line leaves no empty marker pair', () => {
    for (const [line, expected] of [[1, 'A\n/--red\nB\nC\n--/'], [3, '/--red\nA\nB\n--/\nC']]) {
        const input = '/--red\nA\nB\nC\n--/';
        const editor = fixture(input, position(line, 1));
        toggleBlockTint(editor, blockSettings);
        assert.equal(editor.getValue(), expected);
        toggleBlockTint(editor, blockSettings);
        assert.equal(editor.getValue(), input);
    }
    const single = fixture('/--red\nA\n--/', position(1, 1));
    toggleBlockTint(single, blockSettings);
    assert.equal(single.getValue(), 'A');
});

test('partial selections, next-line boundaries and custom delimiters', () => {
    const settings = { blockStartMarker: '[[', blockEndMarker: ']]' };
    const input = '[[teal\nAA\nBB\nCC\nDD\n]]';
    const editor = fixture(input, position(2, 1), position(4, 0));
    toggleBlockTint(editor, settings);
    assert.equal(editor.getValue(), '[[teal\nAA\n]]\nBB\nCC\n[[teal\nDD\n]]');
    assert.deepEqual(editor.getCursor('from'), position(3, 1));
    assert.deepEqual(editor.getCursor('to'), position(5, 0));
    toggleBlockTint(editor, settings);
    assert.equal(editor.getValue(), input);
});

test('mixed selections invert each content line and preserve both untouched colors', () => {
    const input = '/--red\nA\nB\n--/\nC\n/--blue\nD\nE\n--/';
    const editor = fixture(input, position(2, 0), position(6, 1));
    toggleBlockTint(editor, blockSettings);
    assert.equal(editor.getValue(), '/--red\nA\n--/\nB\n/--\nC\n--/\nD\n/--blue\nE\n--/');
    assert.equal(editor.transactions, 1);
    toggleBlockTint(editor, blockSettings);
    assert.equal(editor.getValue(), input);
});

test('table prefix stays anchored while typing, recoloring and deleting', () => {
    for (const invalid of ['', ':', ':r', ':z:text', 'text :r:', '\n:r:', '| :r:', '`:r:`']) {
        assert.equal(cellPrefix(invalid), null);
    }
    for (const tail of ['', '中', '中文', '**bold**', ' :b:']) {
        assert.deepEqual(cellPrefix(':r:' + tail), { from: 0, to: 3, color: 'red' });
    }
    for (const [code, color] of Object.entries({ r: 'red', g: 'green', b: 'blue', y: 'yellow', c: 'cyan', m: 'magenta', a: 'gray' })) {
        assert.deepEqual(cellPrefix(' \t:' + code + ':改色'), { from: 2, to: 5, color });
    }
});
