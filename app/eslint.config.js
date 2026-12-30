// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require("eslint/config");
const tanstackQuery = require("@tanstack/eslint-plugin-query");
const typescriptEslint = require("@typescript-eslint/eslint-plugin");
const expoConfig = require("eslint-config-expo/flat");
const jest = require("eslint-plugin-jest");

const testFiles = [
  "**/*.test.ts",
  "**/*.test.tsx",
  "**/test-utils.tsx",
  "jest.setup.ts",
  "src/testing/**",
];

const useQueryRestriction = {
  name: "@tanstack/react-query",
  importNames: ["useQuery"],
  message:
    "Use useApiQuery from @/api/use-api-query, which pauses queries of screens out of focus.",
};

module.exports = defineConfig([
  expoConfig,
  tanstackQuery.configs["flat/recommended"],
  {
    // Generated or local files, as in .gitignore.
    ignores: [
      ".claude/**",
      ".expo/**",
      "android/**",
      "coverage/**",
      "dist/**",
      "ios/**",
    ],
  },
  {
    rules: {
      "func-style": ["error", "expression"],
      // An anonymous default-exported component loses its state on every Fast
      // Refresh, so route files name it and export it on a separate line.
      "import/no-anonymous-default-export": "error",
      "no-restricted-imports": [
        "error",
        {
          paths: [useQueryRestriction],
          patterns: [
            {
              group: ["@/testing/*", "@/**/test-utils"],
              message: "Test helpers are for tests only.",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["**/*.ts", "**/*.tsx"],
    extends: [typescriptEslint.configs["flat/strict-type-checked"]],
    languageOptions: {
      parserOptions: { projectService: true },
    },
    rules: {
      "@typescript-eslint/restrict-template-expressions": [
        "error",
        {
          allowAny: false,
          allowBoolean: false,
          allowNever: false,
          allowNullish: false,
          allowNumber: true,
          allowRegExp: false,
        },
      ],
      "@typescript-eslint/switch-exhaustiveness-check": "error",
    },
  },
  {
    files: testFiles,
    extends: [jest.configs["flat/recommended"]],
    rules: {
      // Without the pattern above: tests may import the test helpers.
      "no-restricted-imports": ["error", { paths: [useQueryRestriction] }],
      "jest/expect-expect": [
        "error",
        // Helpers that assert.
        { assertFunctionNames: ["expect", "waitForListFetches"] },
      ],
      // Matchers such as expect.objectContaining are typed as any.
      "@typescript-eslint/no-unsafe-assignment": "off",
      // The same rule, except that it allows expect(object.method).
      "@typescript-eslint/unbound-method": "off",
      "jest/unbound-method": "error",
    },
  },
  {
    // The wrapper itself.
    files: ["src/api/use-api-query.ts"],
    rules: {
      "no-restricted-imports": "off",
    },
  },
]);
