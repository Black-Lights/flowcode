/** @type {import('eslint').Linter.Config} */
module.exports = {
  parser: '@typescript-eslint/parser',
  plugins: ['@typescript-eslint', 'import'],
  extends: [
    'eslint:recommended',
    'plugin:@typescript-eslint/strict-type-checked',
    'prettier',
  ],
  rules: {
    // === STRICT TYPE RULES ===
    '@typescript-eslint/no-explicit-any': 'error',
    '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    '@typescript-eslint/consistent-type-imports': ['error', { prefer: 'type-imports' }],
    '@typescript-eslint/no-non-null-assertion': 'warn',

    // === NO ENUMS ===
    'no-restricted-syntax': [
      'error',
      { selector: 'TSEnumDeclaration', message: 'Use `as const` objects instead of enums.' },
    ],

    // === NO DEFAULT EXPORTS ===
    'import/no-default-export': 'error',

    // === IMPORT ORDER ===
    'import/order': [
      'error',
      {
        groups: ['builtin', 'external', 'internal', 'parent', 'sibling', 'index'],
        pathGroups: [
          { pattern: '@flowcode/**', group: 'internal', position: 'before' },
        ],
        pathGroupsExcludedImportTypes: ['builtin'],
        'newlines-between': 'always',
        alphabetize: { order: 'asc' },
      },
    ],

    // === NO CONSOLE ===
    'no-console': ['error', { allow: ['warn', 'error'] }],
  },
};
