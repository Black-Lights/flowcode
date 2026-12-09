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
import { hashText } from './parse/text';
import { FAMILY_OF, LANGUAGE_FAMILY } from './resolve/rules';
import { readProjectScopes } from './resolve/scopes';
import { scanPath, scanProject } from './scan/scan';
import type { ScanOptions, ScannedFile } from './scan/scan';

const DEFAULT_MAX_FILE_BYTES = 2 * 1024 * 1024;

const DECLARATION_FILE = /\.d\.[cm]?ts$/i;
const GITIGNORE_FILE = /(^|\/)\.gitignore$/;

/**
 * Parsing is synchronous. A server that indexes in the background still has to answer
 * requests, so the loop gives the event loop a turn after this many files.
 */
const FILES_PER_TURN = 20;

// ============================================================
//  Types
// ============================================================

export interface IndexProjectOptions {
  /** Files larger than this are skipped and reported as a diagnostic. Default 2 MB. */
  maxFileBytes?: number;
}

/** The result of one indexing run. */
export interface IndexRun {
  graph: CodeGraph;
  /** Files that were parsed in this run. */
  parsed: number;
  /** Files whose facts were taken from the cache, because their content had not changed. */
  reused: number;
  /** Milliseconds spent reading and parsing files. */
  extractMs: number;
  /** Milliseconds spent on the cross-file pass that builds the graph from the facts. */
  resolveMs: number;
}

/**
 * Indexes one project folder more than once. It keeps the facts of every file by the hash
 * of the file's content, so a later run parses only the files that changed; a file that
 * was moved or renamed has the same content and is not parsed again either.
 */
export interface ProjectIndexer {
  /** Absolute path of the project folder. */
  readonly root: string;
  /**
   * Reads the whole folder and builds the graph.
   * @throws IndexerError when the folder does not exist.
   */
  indexAll(): Promise<IndexRun>;
  /**
   * Reads the given paths again and builds the graph from the facts of all files. A path
   * that no longer exists is dropped, with everything below it when it was a folder.
   * @param paths - POSIX paths relative to the project root.
   */
  update(paths: readonly string[]): Promise<IndexRun>;
}

/** What is kept for one file of the project. */
type FileEntry = { facts: FileFacts } | { diagnostic: CodeDiagnostic };

// ============================================================
//  Indexer
// ============================================================

/**
 * Creates an indexer for a project folder. Nothing is read until `indexAll()` is called.
 * @param root - Path of the project folder.
 * @param options - Indexing options.
 */
export async function createProjectIndexer(
  root: string,
  options: IndexProjectOptions = {},
): Promise<ProjectIndexer> {
  const absoluteRoot = resolve(root);
  const maxFileBytes = options.maxFileBytes ?? DEFAULT_MAX_FILE_BYTES;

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
  const scanOptions: ScanOptions = { languageByExtension };

  /** Every indexed file by path. */
  const files = new Map<string, FileEntry>();
  /** Facts by language and content hash. Extraction is pure, so they never go stale. */
  const cache = new Map<string, FileFacts>();
  let parsed = 0;
  let reused = 0;

  /** Reads one file into `files`, from the cache when its content is known. */
  const read = (file: ScannedFile): void => {
    const extractor = extractors.get(file.language);
    // A declaration file describes code that lives elsewhere: it has no blocks of its own.
    if (!extractor || DECLARATION_FILE.test(file.path)) {
      files.delete(file.path);
      return;
    }
    try {
      const size = statSync(file.absolutePath).size;
      if (size > maxFileBytes) {
        files.set(file.path, {
          diagnostic: {
            path: file.path,
            line: 1,
            message: `Skipped: ${String(size)} bytes is over the ${String(maxFileBytes)} byte limit`,
          },
        });
        return;
      }
      const text = readFileSync(file.absolutePath, 'utf8');
      const key = `${file.language}:${hashText(text)}`;
      const known = cache.get(key);
      if (known) {
        reused += 1;
        // The facts of a file hold its path in one place, so a moved file reuses them.
        files.set(file.path, {
          facts: known.path === file.path ? known : { ...known, path: file.path },
        });
        return;
      }
      const facts = extractor.extract(file.path, text);
      parsed += 1;
      cache.set(key, facts);
      files.set(file.path, { facts });
    } catch (error) {
      files.set(file.path, {
        diagnostic: {
          path: file.path,
          line: 1,
          message: `Skipped: ${error instanceof Error ? error.message : String(error)}`,
        },
      });
    }
  };

  /** The cross-file pass over the facts of every file. */
  const build = (extractMs: number): IndexRun => {
    const started = performance.now();
    const facts: FileFacts[] = [];
    const diagnostics: CodeDiagnostic[] = [];
    for (const entry of files.values()) {
      if ('facts' in entry) facts.push(entry.facts);
      else diagnostics.push(entry.diagnostic);
    }
    const ecmaPaths = facts
      .filter((file) => FAMILY_OF[file.language] === LANGUAGE_FAMILY.ECMASCRIPT)
      .map((file) => file.path);
    const graph = buildCodeGraph(basename(absoluteRoot), facts, diagnostics, {
      ecma: readEcmaProjectConfig(absoluteRoot, ecmaPaths),
      scopes: readProjectScopes(
        absoluteRoot,
        facts.map((file) => file.path),
      ),
    });
    const run: IndexRun = {
      graph,
      parsed,
      reused,
      extractMs: Math.round(extractMs),
      resolveMs: Math.round(performance.now() - started),
    };
    parsed = 0;
    reused = 0;
    return run;
  };

  const indexAll = async (): Promise<IndexRun> => {
    if (!isDirectory(absoluteRoot)) {
      throw new IndexerError(`Not a folder: ${absoluteRoot}`, { root: absoluteRoot });
    }
    const started = performance.now();
    const seen = new Set<string>();
    let visited = 0;
    for (const file of scanProject(absoluteRoot, scanOptions)) {
      seen.add(file.path);
      visited += 1;
      if (visited % FILES_PER_TURN === 0) await nextTurn();
      read(file);
    }
    for (const path of [...files.keys()]) {
      if (!seen.has(path)) files.delete(path);
    }
    return build(performance.now() - started);
  };

  const update = async (paths: readonly string[]): Promise<IndexRun> => {
    // A changed `.gitignore` can add or remove any number of files: look at all of them.
    // Only the changed ones are parsed, so this costs a walk of the folder.
    if (paths.some((path) => GITIGNORE_FILE.test(path))) return indexAll();

    const started = performance.now();
    let visited = 0;
    for (const path of new Set(paths)) {
      visited += 1;
      if (visited % FILES_PER_TURN === 0) await nextTurn();
      const file = scanPath(absoluteRoot, path, scanOptions);
      if (file) {
        read(file);
        continue;
      }
      // Gone, ignored, or a folder that was removed with what it held.
      const below = `${path}/`;
      const folderGone = !isDirectory(resolve(absoluteRoot, path));
      for (const known of [...files.keys()]) {
        if (known === path || (folderGone && known.startsWith(below))) files.delete(known);
      }
    }
    return build(performance.now() - started);
  };

  return { root: absoluteRoot, indexAll, update };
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
  const indexer = await createProjectIndexer(root, options);
  return (await indexer.indexAll()).graph;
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
