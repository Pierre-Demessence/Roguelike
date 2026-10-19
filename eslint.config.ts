import antfu from '@antfu/eslint-config';
import { createTypeScriptImportResolver } from 'eslint-import-resolver-typescript';
import importX from 'eslint-plugin-import-x';

const topIdAndName = {
  groups: ['top', 'member', 'multiline-member', 'unknown', 'method', 'multiline-method'],
  partitionByComment: true,
  customGroups: [
    {
      elementNamePattern: '^(?:id|name)$',
      groupName: 'top',
      selector: 'property' as const,
    },
  ],
};

export default antfu(
  {
    ignores: ['dist/**', 'coverage/**', 'docs/**'],
    markdown: false,
    react: true,
    type: 'app',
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
    // Registered as `import-x` because antfu already owns the `import` prefix.
    plugins: {
      'import-x': importX,
    },
    rules: {
      'import-x/no-unresolved': 'error',
    },
    settings: {
      'import-x/resolver-next': [createTypeScriptImportResolver()],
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
      'perfectionist/sort-array-includes': ['warn', { partitionByComment: true }],
      'perfectionist/sort-interfaces': ['error', { ...topIdAndName, order: 'asc', type: 'natural' }],
      'perfectionist/sort-objects': ['error', { ...topIdAndName, order: 'asc', type: 'alphabetical' }],
      'perfectionist/sort-classes': ['error', {
        groups: ['top', 'property', 'constructor', 'method', 'unknown'],
        order: 'asc',
        partitionByComment: true,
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
        partitionByComment: true,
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
    },
  },
  // Reproducibility: gameplay randomness draws from a seeded RandomFn
  {
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/**/*.test.ts'],
    rules: {
      'no-restricted-properties': ['error', {
        message: 'Gameplay randomness draws from a seeded RandomFn (ctx.rng, the floor rng). See docs/technical/map-generation.md.',
        object: 'Math',
        property: 'random',
      }],
    },
  },
);
