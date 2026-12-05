// @ts-check
// ESLint for the TypeScript packages: `pnpm lint` from the repo root (CI runs it too).
// The mobile app (Expo) and data-engineering (Python, ruff) aren't covered here.
import js from "@eslint/js";
import nextPlugin from "@next/eslint-plugin-next";
import { defineConfig } from "eslint/config";
import jsxA11y from "eslint-plugin-jsx-a11y";
import reactHooks from "eslint-plugin-react-hooks";
import globals from "globals";
import tseslint from "typescript-eslint";

export default defineConfig(
  {
    ignores: [
      "**/node_modules/",
      "**/.next/",
      "**/.next-e2e/",
      "**/dist/",
      "**/bundle/",
      "**/playwright-report/",
      "**/test-results/",
      "**/next-env.d.ts",
      ".data/",
      ".turbo/",
      ".vercel/",
      "data-engineering/",
      "frontend/mobile/",
    ],
  },
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    languageOptions: { globals: globals.node },
    rules: {
      // `_name` marks something unused on purpose (a destructured key left out, a required parameter).
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_", ignoreRestSiblings: true }],
    },
  },
  {
    files: ["frontend/web/**/*.{ts,tsx,js,mjs}"],
    languageOptions: { globals: globals.browser },
    settings: { next: { rootDir: "frontend/web/" } },
    extends: [nextPlugin.flatConfig.coreWebVitals, reactHooks.configs.flat.recommended, jsxA11y.flatConfigs.recommended],
    rules: {
      // autoFocus is only used on the field someone just asked for: a form they opened, the search
      // page, a dialog. Nothing steals focus on its own.
      "jsx-a11y/no-autofocus": "off",
    },
  },
);
