// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require("eslint/config");
const tanstackQuery = require("@tanstack/eslint-plugin-query");
const typescriptEslint = require("@typescript-eslint/eslint-plugin");
const expoConfig = require("eslint-config-expo/flat");
const jest = require("eslint-plugin-jest");
const testingLibrary = require("eslint-plugin-testing-library");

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

// The rules of docs/TESTING.md that no plugin covers.
const testSyntaxRestrictions = [
  {
    // jest/require-top-level-describe would also reject top-level hooks.
    selector:
      "Program > ExpressionStatement > CallExpression:matches([callee.name='test'], [callee.object.name='test'], [callee.callee.object.name='test'])",
    message: "Put the test in a describe named for the unit under test.",
  },
  {
    selector:
      "CallExpression[callee.callee.object.name='describe'][callee.callee.property.name='each'] CallExpression[callee.callee.object.name='test'][callee.callee.property.name='each']",
    message: "Don't cross describe.each with test.each.",
  },
  {
    selector: "NewExpression[callee.name='QueryClient']",
    message: "Render through the helpers in @/testing/render-screen.",
  },
  {
    selector:
      "MemberExpression:matches([property.name=/ByTestId$/], [property.name='props'])",
    message:
      "Find it by role or text, or disable this rule with the reason why that can't work.",
  },
  {
    selector:
      "CallExpression[callee.object.name='jest'][callee.property.name='requireActual']:not([typeArguments])",
    message: "Give the module's type: requireActual<typeof Module>.",
  },
];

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
    extends: [
      jest.configs["flat/recommended"],
      testingLibrary.configs["flat/react"],
    ],
    rules: {
      // no-floating-promises covers these two, and their fixers crash
      // require-await when the test isn't async yet.
      "testing-library/await-async-events": "off",
      "testing-library/await-async-utils": "off",
      // The preset is for the web, where fireEvent is synchronous. In React
      // Native Testing Library it returns a promise.
      "testing-library/no-await-sync-events": "off",
      // Would reserve names such as `view` for what render returns.
      "testing-library/render-result-naming-convention": "off",
      // Without the pattern above: tests may import the test helpers.
      "no-restricted-imports": ["error", { paths: [useQueryRestriction] }],
      "no-restricted-syntax": ["error", ...testSyntaxRestrictions],
      "jest/consistent-test-it": [
        "error",
        { fn: "test", withinDescribe: "test" },
      ],
      "jest/max-nested-describe": ["error", { max: 2 }],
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
