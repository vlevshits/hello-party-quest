import babelParser from "@babel/eslint-parser";
import reactHooks from "eslint-plugin-react-hooks";
import jsxA11y from "eslint-plugin-jsx-a11y";

const jsxA11yWarnRules = Object.fromEntries(
  Object.entries(jsxA11y.flatConfigs.recommended.rules ?? {}).map(([rule, setting]) => [
    rule,
    Array.isArray(setting) ? ["warn", ...setting.slice(1)] : "warn",
  ])
);

export default [
  {
    ignores: ["dist/**", "node_modules/**", "src-tauri/**"],
  },
  {
    files: ["src/**/*.{ts,tsx}"],
    languageOptions: {
      // Using @babel/eslint-parser because typescript-eslint 8.x rejects TypeScript 7.0.x at load time.
      parser: babelParser,
      parserOptions: {
        requireConfigFile: false,
        ecmaVersion: "latest",
        sourceType: "module",
        babelOptions: {
          presets: [
            ["@babel/preset-react", { runtime: "automatic" }],
            "@babel/preset-typescript",
          ],
        },
      },
    },
    plugins: {
      "react-hooks": reactHooks,
      "jsx-a11y": jsxA11y,
    },
    rules: {
      ...jsxA11yWarnRules,
      "react-hooks/rules-of-hooks": "warn",
      "react-hooks/exhaustive-deps": "warn",
      "no-restricted-syntax": [
        "warn",
        {
          selector: "MemberExpression[object.name='localStorage']",
          message: "Use usePersistentState / lib/storage instead of direct localStorage access.",
        },
        {
          selector: "Literal[value=/^quest_hub_/]",
          message: "Use StorageKey enum from @/types/enums instead of raw 'quest_hub_*' string literals.",
        },
      ],
    },
  },
  {
    files: ["src/lib/storage.ts", "src/hooks/infra/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-syntax": [
        "warn",
        {
          selector: "Literal[value=/^quest_hub_/]",
          message: "Use StorageKey enum from @/types/enums instead of raw 'quest_hub_*' string literals.",
        },
      ],
    },
  },
  {
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["src/components/ui/**"],
    rules: {
      "no-restricted-imports": [
        "warn",
        {
          patterns: [
            {
              group: [
                "@/components/ui/*",
                "@/components/ui/*/*",
                "**/components/ui/*",
                "**/components/ui/*/*",
                "./ui/*",
                "../ui/*",
                "../../ui/*",
                "./ui/*/*",
                "../ui/*/*",
                "../../ui/*/*",
              ],
              message: "Import UI components from '@/components/ui' barrel instead of deep paths.",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["src/types/enums.ts"],
    rules: {
      "no-restricted-syntax": "off",
    },
  },
];
