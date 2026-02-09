# @flowcode/eslint-config

Shared ESLint configuration for the FlowCode monorepo.

## Configs

- **`index.js`** — Base config for all TypeScript packages
- **`react.js`** — React-specific rules (extends base)

## Usage

In your package's `.eslintrc.js`:

```js
module.exports = {
  extends: [require.resolve('@flowcode/eslint-config')],
  parserOptions: {
    project: './tsconfig.json',
    tsconfigRootDir: __dirname,
  },
};
```

For React apps:

```js
module.exports = {
  extends: [require.resolve('@flowcode/eslint-config/react')],
  parserOptions: {
    project: './tsconfig.json',
    tsconfigRootDir: __dirname,
  },
};
```
