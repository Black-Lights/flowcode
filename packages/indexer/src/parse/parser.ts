import { createRequire } from 'node:module';

import { Language, Parser } from 'web-tree-sitter';
import type { Tree } from 'web-tree-sitter';

import type { CodeLanguage } from '@flowcode/types';

import { IndexerError } from '../errors';

/** Grammar WASM files, resolved from the installed grammar packages. */
const GRAMMAR_WASM: Partial<Record<CodeLanguage, string>> = {
  python: 'tree-sitter-python/tree-sitter-python.wasm',
};

const require = createRequire(import.meta.url);

let runtime: Promise<void> | null = null;
const grammars = new Map<CodeLanguage, Promise<Language>>();

/** A parser bound to one language. */
export interface SourceParser {
  /**
   * Parses text. The caller must call `delete()` on the returned tree when done, because
   * the tree lives in WASM memory.
   */
  parse(text: string): Tree;
}

function loadGrammar(language: CodeLanguage): Promise<Language> {
  const cached = grammars.get(language);
  if (cached) return cached;

  const wasm = GRAMMAR_WASM[language];
  if (wasm === undefined) {
    throw new IndexerError(`No grammar is installed for ${language}`, { language });
  }
  const loading = Language.load(require.resolve(wasm));
  grammars.set(language, loading);
  return loading;
}

/**
 * Creates a parser for a language. The WASM runtime and each grammar are loaded once per
 * process and shared.
 * @param language - The language to parse.
 * @returns A parser ready to use synchronously.
 */
export async function createSourceParser(language: CodeLanguage): Promise<SourceParser> {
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
