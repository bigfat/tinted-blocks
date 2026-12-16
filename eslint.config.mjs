import { defineConfig, globalIgnores } from "eslint/config";
import js from "@eslint/js";
import tseslint from "typescript-eslint";
import obsidianmd from "eslint-plugin-obsidianmd";

export default defineConfig([
	globalIgnores(["main.js", "esbuild.config.mjs", "version-bump.mjs", "debug-eslint.mjs"]),
	...obsidianmd.configs.recommended,
	{
		languageOptions: {
			parserOptions: { projectService: { allowDefaultProject: ["eslint.config.mjs", "tests/*.mjs"] } },
		},
	},
	{ files: ["tests/*.mjs"], extends: [tseslint.configs.disableTypeChecked, js.configs.recommended] },
]);
