import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = [
  ...nextVitals,
  ...nextTs,
  {
    ignores: [
      ".next/**",
      "public/pyodide/**",
      "public/sandbox/**",
      "public/vs/**",
      "public/content/**",
      "playwright-report/**",
      "test-results/**",
      "vendor/**",
      "next-env.d.ts",
    ],
  },
];

export default eslintConfig;
