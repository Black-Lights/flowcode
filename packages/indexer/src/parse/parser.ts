import { createRequire } from 'node:module';

import { Language, Parser } from 'web-tree-sitter';
import type { Tree } from 'web-tree-sitter';

import { IndexerError } from '../errors';

/** The grammars the indexer can load. TSX is its own grammar: JSX changes how `<` is read. */
export const GRAMMAR = {
  PYTHON: 'python',
  JAVASCRIPT: 'javascript',
  TYPESCRIPT: 'typescript',
  TSX: 'tsx',
  HTML: 'html',
} as const;

export type Grammar = (typeof GRAMMAR)[keyof typeof GRAMMAR];

/** Grammar WASM files, resolved from the installed grammar packages. */
const GRAMMAR_WASM: Record<Grammar, string> = {
  python: 'tree-sitter-python/tree-sitter-python.wasm',
  javascript: 'tree-sitter-javascript/tree-sitter-javascript.wasm',
  typescript: 'tree-sitter-typescript/tree-sitter-typescript.wasm',
  tsx: 'tree-sitter-typescript/tree-sitter-tsx.wasm',
  html: 'tree-sitter-html/tree-sitter-html.wasm',
};

const require = createRequire(import.meta.url);

let runtime: Promise<void> | null = null;
const grammars = new Map<Grammar, Promise<Language>>();

/** A parser bound to one language. */
export interface SourceParser {
  /**
   * Parses text. The caller must call `delete()` on the returned tree when done, because
   * the tree lives in WASM memory.
   */
  parse(text: string): Tree;
}

function loadGrammar(grammar: Grammar): Promise<Language> {
  const cached = grammars.get(grammar);
  if (cached) return cached;

  const loading = Language.load(require.resolve(GRAMMAR_WASM[grammar]));
  grammars.set(grammar, loading);
  return loading;
}

/**
 * Creates a parser for a language. The WASM runtime and each grammar are loaded once per
 * process and shared.
 * @param language - The language to parse.
 * @returns A parser ready to use synchronously.
 */
export async function createSourceParser(language: Grammar): Promise<SourceParser> {
  runtime ??= Parser.init();
  await runtime;

  const parser = new Parser();
  parser.setLanguage(await loadGrammar(language));

  return {
    parse(text: string): Tree {
      const tree = parser.parse(text);
      if (tree === null) {
        throw new IndexerError(`The ${language} parser returned no tree`, { language });
      }
      return tree;
    },
  };
}
