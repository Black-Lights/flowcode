import { readFileSync, statSync } from 'node:fs';
import { basename, resolve } from 'node:path';

import type { CodeDiagnostic, CodeGraph, CodeLanguage } from '@flowcode/types';

import { IndexerError } from './errors';
import { buildCodeGraph } from './graph/build';
import type { FileFacts, LanguageExtractor } from './languages/language';
import { createPythonExtractor } from './languages/python/extract';
import { scanProject } from './scan/scan';

const DEFAULT_MAX_FILE_BYTES = 2 * 1024 * 1024;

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
  for (const extractor of [await createPythonExtractor()]) {
    extractors.set(extractor.language, extractor);
    for (const extension of extractor.extensions) {
      languageByExtension.set(extension, extractor.language);
    }
  }

  const maxFileBytes = options.maxFileBytes ?? DEFAULT_MAX_FILE_BYTES;
  const facts: FileFacts[] = [];
  const diagnostics: CodeDiagnostic[] = [];
  for (const file of scanProject(absoluteRoot, { languageByExtension })) {
    const extractor = extractors.get(file.language);
    if (!extractor) continue;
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

  return buildCodeGraph(basename(absoluteRoot), facts, diagnostics);
}

function isDirectory(path: string): boolean {
  try {
    return statSync(path).isDirectory();
  } catch {
    return false;
  }
}
