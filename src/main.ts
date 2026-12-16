import { type Editor, MarkdownView, Plugin } from 'obsidian';
import type { Extension } from '@codemirror/state';
import { DEFAULT_SETTINGS, readSettings, TintedBlocksSettingTab, type TintedBlocksSettings } from './settings';
import { createBlockTinter } from './block-tint';
import { ReadingBlocks } from './reading-blocks';
import { createInlineHighlighter, processInlineHighlight } from './inline-highlight';
import { createTableTintPlugin, processTableTinting } from './table-tint';
import { toggleBlockTint } from './toggle-block';
import { toggleInlineHighlight } from './toggle-inline';

export default class TintedBlocksPlugin extends Plugin {
    settings: TintedBlocksSettings = { ...DEFAULT_SETTINGS };
    private extensions: Extension[] = [];
    private reading!: ReadingBlocks;

    async onload() {
        this.reading = new ReadingBlocks();
        this.settings = readSettings(await this.loadData());
        this.configure();
        this.registerEditorExtension(this.extensions);
        this.registerMarkdownPostProcessor((element, ctx) => {
            const s = this.settings;
            if (s.enableInlineHighlight) processInlineHighlight(element, s.inlineMarker);
            if (s.enableBlockTint) this.reading.process(element, ctx, s);
            if (s.enableTableTint) processTableTinting(element);
        });
        this.addSettingTab(new TintedBlocksSettingTab(this.app, this));

        const actions = [
            { id: 'toggle-block-tint', name: 'Tint block', icon: 'paint-bucket',
                enabled: () => this.settings.enableBlockTint, run: toggleBlockTint },
            { id: 'toggle-inline-highlight', name: 'Highlight text', icon: 'highlighter',
                enabled: () => this.settings.enableInlineHighlight,
                run: (editor: Editor) => toggleInlineHighlight(editor, this.settings.inlineMarker) }
        ];
        for (const action of actions) {
            this.addCommand({
                id: action.id,
                name: action.name,
                editorCheckCallback: (checking, editor) => {
                    if (!action.enabled()) return false;
                    if (!checking) action.run(editor, this.settings);
                    return true;
                }
            });
        }
        this.registerEvent(this.app.workspace.on('editor-menu', (menu, editor) => {
            for (const action of actions) {
                if (action.enabled()) menu.addItem(item => item.setTitle(action.name).setIcon(action.icon)
                    .onClick(() => action.run(editor, this.settings)));
            }
        }));
    }

    private configure() {
        const s = this.settings;
        this.extensions.length = 0;
        if (s.enableBlockTint) this.extensions.push(createBlockTinter(s));
        if (s.enableInlineHighlight) this.extensions.push(createInlineHighlighter(s.inlineMarker));
        if (s.enableTableTint) this.extensions.push(createTableTintPlugin());
    }

    async saveSettings() {
        this.settings = readSettings(this.settings);
        this.configure();
        this.app.workspace.updateOptions();
        this.app.workspace.iterateAllLeaves(leaf => {
            if (leaf.view instanceof MarkdownView && leaf.view.getMode() === 'preview') {
                leaf.view.previewMode.rerender(true);
            }
        });
        await this.saveData(this.settings);
    }

    onunload() {
        this.reading.destroy();
    }
}
