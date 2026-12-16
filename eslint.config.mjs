import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Material generado para video y presentaciones, ajeno a la aplicación.
    "video/**",
    "output/**",
    "tmp/**",
    ".codex-build/**",
    ".codex-finalizer/**",
  ]),
]);

export default eslintConfig;
