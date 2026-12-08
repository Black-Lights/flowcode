import { readFileSync, statSync } from 'node:fs';
import { basename, resolve } from 'node:path';

import type { CodeDiagnostic, CodeGraph, CodeLanguage } from '@flowcode/types';

import { IndexerError } from './errors';
import { buildCodeGraph } from './graph/build';
import { readEcmaProjectConfig } from './languages/ecmascript/config';
import {
  createJavaScriptExtractor,
  createTypeScriptExtractor,
} from './languages/ecmascript/extract';
import type { FileFacts, LanguageExtractor } from './languages/language';
import { createPythonExtractor } from './languages/python/extract';
import { FAMILY_OF, LANGUAGE_FAMILY } from './resolve/rules';
import { scanProject } from './scan/scan';

const DEFAULT_MAX_FILE_BYTES = 2 * 1024 * 1024;

const DECLARATION_FILE = /\.d\.[cm]?ts$/i;

/**
 * Parsing is synchronous. A server that indexes in the background still has to answer
 * requests, so the loop gives the event loop a turn after this many files.
 */
const FILES_PER_TURN = 20;

export interface IndexProjectOptions {
  /** Files larger than this are skipped and reported as a diagnostic. Default 2 MB. */
  maxFileBytes?: number;
}

/**
 * Indexes a project folder into a code graph.
 * @param root - Path of the project folder.
 * @param options - Indexing options.
 * @returns The graph. It is derived from the files alone and is the same on every run.
 * @throws IndexerError when the folder does not exist.
 */
export async function indexProject(
  root: string,
  options: IndexProjectOptions = {},
): Promise<CodeGraph> {
  const absoluteRoot = resolve(root);
  if (!isDirectory(absoluteRoot)) {
    throw new IndexerError(`Not a folder: ${absoluteRoot}`, { root: absoluteRoot });
  }

  const extractors = new Map<CodeLanguage, LanguageExtractor>();
  const languageByExtension = new Map<string, CodeLanguage>();
  const available = await Promise.all([
    createPythonExtractor(),
    createJavaScriptExtractor(),
    createTypeScriptExtractor(),
  ]);
  for (const extractor of available) {
    extractors.set(extractor.language, extractor);
    for (const extension of extractor.extensions) {
      languageByExtension.set(extension, extractor.language);
    }
  }

  const maxFileBytes = options.maxFileBytes ?? DEFAULT_MAX_FILE_BYTES;
  const facts: FileFacts[] = [];
  const diagnostics: CodeDiagnostic[] = [];
  let visited = 0;
  for (const file of scanProject(absoluteRoot, { languageByExtension })) {
    const extractor = extractors.get(file.language);
    // A declaration file describes code that lives elsewhere: it has no blocks of its own.
    if (!extractor || DECLARATION_FILE.test(file.path)) continue;
    visited += 1;
    if (visited % FILES_PER_TURN === 0) await nextTurn();
    try {
      const size = statSync(file.absolutePath).size;
      if (size > maxFileBytes) {
        diagnostics.push({
          path: file.path,
          line: 1,
          message: `Skipped: ${String(size)} bytes is over the ${String(maxFileBytes)} byte limit`,
        });
        continue;
      }
      facts.push(extractor.extract(file.path, readFileSync(file.absolutePath, 'utf8')));
    } catch (error) {
      diagnostics.push({
        path: file.path,
        line: 1,
        message: `Skipped: ${error instanceof Error ? error.message : String(error)}`,
      });
    }
  }

  const ecmaPaths = facts
    .filter((file) => FAMILY_OF[file.language] === LANGUAGE_FAMILY.ECMASCRIPT)
    .map((file) => file.path);
  return buildCodeGraph(basename(absoluteRoot), facts, diagnostics, {
    ecma: readEcmaProjectConfig(absoluteRoot, ecmaPaths),
  });
}

/** Resolves after pending I/O callbacks have run. */
function nextTurn(): Promise<void> {
  return new Promise((resolve) => {
    setImmediate(resolve);
  });
}

function isDirectory(path: string): boolean {
  try {
    return statSync(path).isDirectory();
  } catch {
    return false;
  }
}
