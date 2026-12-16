import { Platform, PluginSettingTab, requireApiVersion, Setting, type App, type SettingDefinitionRender, type TextComponent } from 'obsidian';
import type TintedBlocksPlugin from './main';
import { validColor } from './syntax';

export const DEFAULT_SETTINGS = {
    enableBlockTint: true,
    blockStartMarker: '/--',
    blockEndMarker: '--/',
    defaultColor: '#555555',
    enableInlineHighlight: true,
    inlineMarker: '::',
    enableTableTint: true
};
export type TintedBlocksSettings = typeof DEFAULT_SETTINGS;
type Marker = 'blockStartMarker' | 'blockEndMarker' | 'inlineMarker';
type Flag = 'enableBlockTint' | 'enableInlineHighlight' | 'enableTableTint';

export function readSettings(data: unknown): TintedBlocksSettings {
    const result = { ...DEFAULT_SETTINGS };
    if (!data || typeof data !== 'object') return result;
    const fields = data as Record<string, unknown>;
    for (const key of ['enableBlockTint', 'enableInlineHighlight', 'enableTableTint'] as const) {
        if (typeof fields[key] === 'boolean') result[key] = fields[key];
    }
    for (const key of ['blockStartMarker', 'blockEndMarker', 'inlineMarker'] as const) {
        const value = fields[key];
        if (typeof value === 'string' && value.trim() && !/[\r\n]/.test(value)) result[key] = value.trim();
    }
    if (result.blockEndMarker.startsWith(result.blockStartMarker)) {
        result.blockStartMarker = DEFAULT_SETTINGS.blockStartMarker;
        result.blockEndMarker = DEFAULT_SETTINGS.blockEndMarker;
    }
    if (typeof fields.defaultColor === 'string' && validColor(fields.defaultColor.trim())) {
        result.defaultColor = fields.defaultColor.trim();
    }
    return result;
}

type Row = Omit<SettingDefinitionRender, 'render' | 'visible'> & {
    render: (setting: Setting) => void;
    visible?: () => boolean;
};

export class TintedBlocksSettingTab extends PluginSettingTab {
    constructor(app: App, private owner: TintedBlocksPlugin) {
        super(app, owner);
    }

    getSettingDefinitions(): Row[] {
        const enabled = (key: Flag) => () => this.owner.settings[key];
        const toggle = (name: string, key: Flag, desc: string): Row => ({
            name, desc,
            render: row => {
                row.addToggle(control => control.setValue(this.owner.settings[key]).onChange(async value => {
                    this.owner.settings[key] = value;
                    await this.owner.saveSettings();
                    if (requireApiVersion('1.13.0')) {
                        this.refreshDomState();
                    } else {
                        this.display();
                    }
                }));
            }
        });
        const marker = (name: string, key: Marker): Row => ({
            name,
            visible: enabled(key === 'inlineMarker' ? 'enableInlineHighlight' : 'enableBlockTint'),
            render: row => {
                row.addText(field => {
                    field.setPlaceholder(DEFAULT_SETTINGS[key]).setValue(this.owner.settings[key]);
                    // Commit on change, not each keystroke. Keep incomplete delimiters out of the parser.
                    field.inputEl.onchange = () => {
                        const value = field.getValue().trim() || DEFAULT_SETTINGS[key];
                        const next = { ...this.owner.settings, [key]: value };
                        if (next.blockEndMarker.startsWith(next.blockStartMarker)) {
                            row.setDesc('The end marker cannot begin with the start marker.');
                            field.setValue(this.owner.settings[key]);
                            return;
                        }
                        row.setDesc('');
                        field.setValue(value);
                        if (this.owner.settings[key] === value) return;
                        this.owner.settings[key] = value;
                        void this.owner.saveSettings();
                    };
                });
            }
        });
        const s = this.owner.settings;
        const keys = Platform.isMacOS || Platform.isIosApp ? '⌘ ⇧ ' : 'Ctrl + Shift + ';
        const hotkeys = createFragment();
        hotkeys.append('No hotkeys are assigned by default. Search for “Tinted Blocks” in settings → hotkeys.');
        hotkeys.createEl('br');
        hotkeys.append("Tint block: " + keys + "'");
        hotkeys.createEl('br');
        hotkeys.append('Highlight text: ' + keys + 'B or ' + keys + 'H');
        return [
            { name: 'Hotkeys', desc: hotkeys,
                render: () => {} },
            toggle('Block tinting', 'enableBlockTint',
                'Put ' + s.blockStartMarker + 'blue above the text and ' + s.blockEndMarker + ' below it.'),
            marker('Block start marker', 'blockStartMarker'),
            marker('Block end marker', 'blockEndMarker'),
            { name: 'Default block color', visible: enabled('enableBlockTint'),
                render: row => this.colorPicker(row) },
            toggle('Inline highlighting', 'enableInlineHighlight',
                'Try ' + s.inlineMarker + 'text' + s.inlineMarker + ' or ' + s.inlineMarker + 'g:text' + s.inlineMarker + '. Colors: r, g, b, y, c, m.'),
            marker('Inline marker', 'inlineMarker'),
            toggle('Table cell tinting', 'enableTableTint',
                'Start a cell with :r: for red or :a: for gray. Experimental in live preview.')
        ];
    }

    private colorPicker(row: Setting) {
        const preview = row.descEl.createDiv({ cls: 'tinted-blocks-preview', text: 'Color preview' });
        const show = (value: string) => preview.style.setProperty('--tint-color', value);
        const save = (value: string) => {
            show(value);
            if (value === this.owner.settings.defaultColor) return;
            this.owner.settings.defaultColor = value;
            void this.owner.saveSettings();
        };
        const hex = (value: string) => /^#[\da-f]{3}$/i.test(value)
            ? value.replace(/[\da-f]/gi, digit => digit + digit) : value;
        let text: TextComponent;
        show(this.owner.settings.defaultColor);
        row.addText(input => { text = input.setValue(this.owner.settings.defaultColor); });
        row.addColorPicker(picker => {
            const sync = (value: string) => {
                const expanded = hex(value);
                if (/^#[\da-f]{6}$/i.test(expanded)) picker.setValue(expanded);
            };
            sync(this.owner.settings.defaultColor);
            text.inputEl.onchange = () => {
                const value = text.getValue().trim() || DEFAULT_SETTINGS.defaultColor;
                if (!validColor(value)) {
                    text.setValue(this.owner.settings.defaultColor);
                    return;
                }
                text.setValue(value);
                sync(value);
                save(value);
            };
            picker.onChange(value => {
                text.setValue(value);
                save(value);
            });
        });
    }

    // Obsidian before 1.13 renders settings imperatively.
    display() {
        this.containerEl.empty();
        for (const item of this.getSettingDefinitions()) {
            if (item.visible && !item.visible()) continue;
            const row = new Setting(this.containerEl).setName(item.name);
            if (item.desc) row.setDesc(item.desc);
            item.render(row);
        }
    }
}
