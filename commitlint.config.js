module.exports = {
  extends: ['@commitlint/config-conventional'],
  rules: {
    'scope-enum': [
      2,
      'always',
      [
        'canvas',
        'ai',
        'agentic',
        'graph',
        'code-gen',
        'execution',
        'ui',
        'api',
        'quota',
        'deps',
        'ci',
        'indexer',
        'terminal',
      ],
    ],
  },
};
