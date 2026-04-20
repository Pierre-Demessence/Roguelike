import antfu from '@antfu/eslint-config';
import * as pluginImportX from 'eslint-plugin-import-x';

export default antfu(
  {
    ignores: ['docs/**', 'coverage/**', 'packages/*/docs/**'],
    markdown: false,
    react: true,
    typescript: true,
    stylistic: {
      indent: 2,
      quotes: 'single',
      semi: true,
    },
  },
  {
    languageOptions: {
      ecmaVersion: 2022,
    },
  },
  {
    plugins: {
      'import-x': pluginImportX,
    },
    rules: {
      'import-x/no-unresolved': 'error',
    },
    settings: {
      'import-x/resolver': {
        typescript: true,
      },
    },
  },
  // Rule overrides: disabled rules
  {
    rules: {
      // confirm() usage for destructive actions is appropriate in game UI
      'no-alert': 'off',
      // Preact uses @prefresh/vite, not React Fast Refresh
      'react-refresh/only-export-components': 'off',
      // Preact signals are stable refs; exhaustive-deps produces many false positives
      'react/exhaustive-deps': 'off',
      // React 19 APIs not available in Preact
      'react/no-context-provider': 'off',
      // Non-hook functions named with "use" prefix (e.g. useItem in game logic)
      'react/no-unnecessary-use-prefix': 'off',
      'react/no-use-context': 'off',
      // const X = { ... } as const + type X = ... is a valid TS pattern
      'ts/no-redeclare': 'off',
    },
  },
  // Perfectionist: sorting rules
  {
    rules: {
      'perfectionist/sort-classes': ['error', {
        groups: ['top', 'property', 'constructor', 'method', 'unknown'],
        order: 'asc',
        type: 'natural',
        customGroups: [
          { elementNamePattern: '^(?:id|name)$', groupName: 'top' },
        ],
      }],
      'perfectionist/sort-exports': ['error', {
        groups: ['type-export', 'value-export'],
        newlinesBetween: 1,
        order: 'asc',
        type: 'natural',
      }],
      'perfectionist/sort-imports': ['error', {
        newlinesBetween: 1,
        order: 'asc',
        type: 'natural',
        groups: [
          'type-import',
          ['type-parent', 'type-sibling', 'type-index', 'type-internal'],
          'value-builtin',
          'value-external',
          'value-internal',
          ['value-parent', 'value-sibling', 'value-index'],
          'side-effect',
          'ts-equals-import',
          'unknown',
        ],
      }],
      'perfectionist/sort-interfaces': ['error', {
        groups: ['top', 'member', 'multiline-member', 'unknown', 'method', 'multiline-method'],
        order: 'asc',
        type: 'natural',
        customGroups: [
          { elementNamePattern: '^(?:id|name)$', groupName: 'top' },
        ],
      }],
      'perfectionist/sort-objects': ['error', {
        groups: ['top', 'member', 'multiline-member', 'unknown', 'method', 'multiline-method'],
        order: 'asc',
        type: 'natural',
        customGroups: [
          { elementNamePattern: '^(?:id|name)$', groupName: 'top' },
        ],
      }],
    },
  },
  // Engine purity: packages/ecs/** must not import game-specific code.
  // Anything outside its own package (@/*, relative parent escapes, @pierre/ecs self-imports)
  // is a build-blocking error. This replaces the convention-only rule.
  // Examples under packages/ecs/examples/** are excluded — they are consumer
  // demos that intentionally import via the `@pierre/ecs` package alias.
  {
    files: ['packages/ecs/**/*.ts'],
    ignores: ['packages/ecs/examples/**'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [
          { group: ['@/*'], message: 'packages/ecs/ must not import from the game (@/). Keep the engine project-agnostic.' },
          { group: ['@pierre/ecs', '@pierre/ecs/*'], message: 'packages/ecs/ files must use relative imports, not the package alias.' },
          { group: ['**/../../src/*', '**/../../../src/*'], message: 'packages/ecs/ must not reach into src/. Keep the engine project-agnostic.' },
        ],
      }],
    },
  },
);
