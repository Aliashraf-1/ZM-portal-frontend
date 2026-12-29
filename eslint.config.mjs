import { defineConfig, globalIgnores } from "eslint/config";
import nextPlugin from "@next/eslint-plugin-next";
import reactPlugin from "eslint-plugin-react";
import globals from "globals";

const nextCoreRules = nextPlugin.flatConfig.coreWebVitals;

export default defineConfig([
  {
    files: ["**/*.{js,jsx,mjs}"],
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",
      globals: { ...globals.browser, ...globals.node },
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    plugins: { ...nextCoreRules.plugins, react: reactPlugin },
    rules: {
      ...nextCoreRules.rules,
      "@next/next/no-img-element": "off",
      "react/jsx-uses-vars": "error",
      "no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_", caughtErrorsIgnorePattern: "^_" }],
      "no-undef": "error",
    },
  },
  globalIgnores([".next/**", "out/**", "build/**", "node_modules/**", "public/pdfjs/**"]),
]);
