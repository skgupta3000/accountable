// ESLint for the frontend, the end-to-end tests and the scripts. Prettier owns the formatting.
import js from "@eslint/js";
import jsxA11y from "eslint-plugin-jsx-a11y-x";
import reactHooks from "eslint-plugin-react-hooks";
import { defineConfig, globalIgnores } from "eslint/config";
import globals from "globals";
import tseslint from "typescript-eslint";

export default defineConfig([
  // The course and other students' work come from upstream, so they're left as they are.
  globalIgnores([
    "**/dist/",
    "**/coverage/",
    "test-results/",
    "playwright-report/",
    ".venv/",
    "course/",
    "community_contributions/",
    "docs/",
  ]),
  js.configs.recommended,
  tseslint.configs.recommended,
  { rules: { complexity: ["error", 15] } },
  {
    files: ["frontend/src/**/*.{ts,tsx}"],
    extends: [reactHooks.configs.flat.recommended, jsxA11y.configs.recommended],
    languageOptions: { globals: globals.browser },
  },
  {
    files: ["scripts/**", "e2e/**", "*.config.{mjs,ts}", "frontend/*.config.ts"],
    languageOptions: { globals: globals.node },
  },
]);
