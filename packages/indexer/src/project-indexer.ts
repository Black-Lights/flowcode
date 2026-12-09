import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { rename, writeFile } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';

import type { CodeDiagnostic, CodeGraph, CodeLanguage } from '@flowcode/types';

import { IndexerError } from './errors';
import { GraphBuilder } from './graph/build';
import type { ProjectConfig } from './graph/build';
import { readEcmaProjectConfig } from './languages/ecmascript/config';
import {
  createJavaScriptExtractor,
  createTypeScriptExtractor,
} from './languages/ecmascript/extract';
import { FACTS_VERSION } from './languages/language';
import type { FileFacts, LanguageExtractor } from './languages/language';
import { createCssExtractor, createHtmlExtractor } from './languages/markup/extract';
import { createPythonExtractor } from './languages/python/extract';
import { hashText } from './parse/text';
import { FAMILY_OF, LANGUAGE_FAMILY } from './resolve/rules';
import { readProjectScopes } from './resolve/scopes';
import { scanPath, scanProject } from './scan/scan';
import type { ScanOptions, ScannedFile } from './scan/scan';

const DEFAULT_MAX_FILE_BYTES = 2 * 1024 * 1024;

const DECLARATION_FILE = /\.d\.[cm]?ts$/i;
const GITIGNORE_FILE = /(^|\/)\.gitignore$/;

/** Where the facts are kept between runs, inside the project folder. */
const CACHE_FOLDER = ['.flowcode', 'cache'] as const;
const CACHE_FILE = 'facts.json';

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
  /**
   * Keep the facts of every file in `.flowcode/cache/facts.json` inside the project, and
   * start from them next time: a file with the same size and modification time is then
   * not read at all. Default false, so that indexing a folder writes nothing into it
   * unless asked.
   */
  cache?: boolean;
}

export interface IndexAllOptions {
  /**
   * Read every file, whatever its size and modification time say. For a refresh the user
   * asks for: a file can change without either changing.
   */
  fresh?: boolean;
}

/** The result of one indexing run. */
export interface IndexRun {
  graph: CodeGraph;
  /** Files that were parsed in this run. */
  parsed: number;
  /** Files that were read and had content whose facts were already known. */
  reused: number;
  /** Files not read at all: the facts on disk were written for the same size and time. */
  untouched: number;
  /** Milliseconds spent listing, reading and parsing files. */
  extractMs: number;
  /** Milliseconds spent on the cross-file pass that builds the graph from the facts. */
  resolveMs: number;
  /** True when the cross-file pass resolved every file, false when only what changed. */
  full: boolean;
  /** Files the cross-file pass resolved. */
  resolved: number;
}

/**
 * Indexes one project folder more than once. It keeps the facts of every file by the hash
 * of the file's content, so a later run parses only the files that changed; a file that
 * was moved or renamed has the same content and is not parsed again either. The
 * cross-file pass is kept too (`GraphBuilder`), so a change resolves only what it reaches.
 */
export interface ProjectIndexer {
  /** Absolute path of the project folder. */
  readonly root: string;
  /**
   * Reads the whole folder and builds the graph.
   * @throws IndexerError when the folder does not exist.
   */
  indexAll(options?: IndexAllOptions): Promise<IndexRun>;
  /**
   * Reads the given paths again and builds the graph from the facts of all files. A path
   * that no longer exists is dropped, with everything below it when it was a folder.
   * @param paths - POSIX paths relative to the project root.
   */
  update(paths: readonly string[]): Promise<IndexRun>;
  /**
   * Writes the facts to the project's cache folder, when the indexer was created with
   * `cache`. Safe to call often: it writes only when something changed since the last time.
   * @returns True when a file was written.
   */
  saveCache(): Promise<boolean>;
}

/** Size and modification time of a file when its facts were taken. */
interface FileStamp {
  size: number;
  mtimeMs: number;
}

/** What is kept for one file of the project. */
type FileEntry =
  | { facts: FileFacts; stamp: FileStamp; key: string }
  | { diagnostic: CodeDiagnostic };

/** The cache file: for each path its stamp and the key of its facts; facts once per content. */
interface DiskCache {
  version: string;
  files: Record<string, [size: number, mtimeMs: number, key: string]>;
  facts: Record<string, FileFacts>;
}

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
  const cacheFolder = join(absoluteRoot, ...CACHE_FOLDER);
  const cachePath = join(cacheFolder, CACHE_FILE);

  const extractors = new Map<CodeLanguage, LanguageExtractor>();
  const languageByExtension = new Map<string, CodeLanguage>();
  const available = await Promise.all([
    createPythonExtractor(),
    createJavaScriptExtractor(),
    createTypeScriptExtractor(),
    createHtmlExtractor(),
  ]);
  for (const extractor of [...available, createCssExtractor()]) {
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
  /** What the cache file said about each path, until the path is first looked at. */
  let onDisk: Map<string, { stamp: FileStamp; key: string }> | null = null;
  const builder = new GraphBuilder(basename(absoluteRoot));
  let config: { paths: string; value: ProjectConfig } | null = null;
  let parsed = 0;
  let reused = 0;
  let untouched = 0;
  /** True when `files` differs from what the cache file holds. */
  let unsaved = false;

  /** Reads the cache file once. A missing, unreadable or outdated one is no cache. */
  const loadDisk = (): Map<string, { stamp: FileStamp; key: string }> => {
    const known = new Map<string, { stamp: FileStamp; key: string }>();
    if (options.cache !== true) return known;
    try {
      const stored = JSON.parse(readFileSync(cachePath, 'utf8')) as Partial<DiskCache> | null;
      if (stored?.version !== FACTS_VERSION || !stored.files || !stored.facts) return known;
      for (const [key, facts] of Object.entries(stored.facts)) cache.set(key, facts);
      for (const [path, [size, mtimeMs, key]] of Object.entries(stored.files)) {
        known.set(path, { stamp: { size, mtimeMs }, key });
      }
    } catch {
      // No cache, or one that cannot be read: every file is parsed, as on a first run.
      known.clear();
    }
    return known;
  };

  /** The facts of a file under the path it has now: a moved file reuses them. */
  const at = (facts: FileFacts, path: string): FileFacts =>
    facts.path === path ? facts : { ...facts, path };

  /**
   * Reads one file into `files`, from the cache when its content is known.
   * @param trustStamp - Take the facts the cache file has for the path when the file's
   *   size and modification time are what they were then, without reading the file.
   */
  const read = (file: ScannedFile, trustStamp: boolean): void => {
    const extractor = extractors.get(file.language);
    // A declaration file describes code that lives elsewhere: it has no blocks of its own.
    if (!extractor || DECLARATION_FILE.test(file.path)) {
      if (files.delete(file.path)) unsaved = true;
      return;
    }
    try {
      const { size, mtimeMs } = statSync(file.absolutePath);
      const stamp: FileStamp = { size, mtimeMs };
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

      const before = files.get(file.path);
      const remembered =
        before && 'facts' in before
          ? { stamp: before.stamp, key: before.key }
          : onDisk?.get(file.path);
      if (
        trustStamp &&
        remembered?.stamp.size === size &&
        remembered.stamp.mtimeMs === mtimeMs &&
        remembered.key.startsWith(`${file.language}:`)
      ) {
        const facts = cache.get(remembered.key);
        if (facts) {
          untouched += 1;
          files.set(file.path, { facts: at(facts, file.path), stamp, key: remembered.key });
          return;
        }
      }

      const text = readFileSync(file.absolutePath, 'utf8');
      const key = `${file.language}:${hashText(text)}`;
      const known = cache.get(key);
      unsaved = true;
      if (known) {
        reused += 1;
        files.set(file.path, { facts: at(known, file.path), stamp, key });
        return;
      }
      const facts = extractor.extract(file.path, text);
      parsed += 1;
      cache.set(key, facts);
      files.set(file.path, { facts, stamp, key });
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

  /**
   * Manifests, path aliases and sub-projects. They are read from disk, so they are read
   * again only when asked to or when the set of indexed files changed.
   */
  const configFor = (facts: readonly FileFacts[], reread: boolean): ProjectConfig => {
    const paths = facts.map((file) => file.path).join('\n');
    if (config && !reread && config.paths === paths) return config.value;
    const ecmaPaths = facts
      .filter((file) => FAMILY_OF[file.language] === LANGUAGE_FAMILY.ECMASCRIPT)
      .map((file) => file.path);
    const value: ProjectConfig = {
      ecma: readEcmaProjectConfig(absoluteRoot, ecmaPaths),
      scopes: readProjectScopes(
        absoluteRoot,
        facts.map((file) => file.path),
      ),
    };
    config = { paths, value };
    return value;
  };

  /** The cross-file pass over the facts of every file. */
  const build = (extractMs: number, rereadConfig: boolean): IndexRun => {
    const started = performance.now();
    const facts: FileFacts[] = [];
    const diagnostics: CodeDiagnostic[] = [];
    for (const entry of files.values()) {
      if ('facts' in entry) facts.push(entry.facts);
      else diagnostics.push(entry.diagnostic);
    }
    const graph = builder.update(facts, diagnostics, configFor(facts, rereadConfig));
    const run: IndexRun = {
      graph,
      parsed,
      reused,
      untouched,
      extractMs: Math.round(extractMs),
      resolveMs: Math.round(performance.now() - started),
      full: builder.stats.full,
      resolved: builder.stats.resolved,
    };
    parsed = 0;
    reused = 0;
    untouched = 0;
    return run;
  };

  const indexAll = async (run: IndexAllOptions = {}): Promise<IndexRun> => {
    if (!isDirectory(absoluteRoot)) {
      throw new IndexerError(`Not a folder: ${absoluteRoot}`, { root: absoluteRoot });
    }
    const started = performance.now();
    onDisk ??= loadDisk();
    const seen = new Set<string>();
    let turnAt = FILES_PER_TURN;
    for (const file of scanProject(absoluteRoot, scanOptions)) {
      seen.add(file.path);
      read(file, run.fresh !== true);
      // Only reading and parsing take time: a file whose facts were taken from the cache
      // costs one look at its size and date, and needs no pause.
      if (parsed + reused >= turnAt) {
        turnAt = parsed + reused + FILES_PER_TURN;
        await nextTurn();
      }
    }
    for (const path of [...files.keys()]) {
      if (!seen.has(path) && files.delete(path)) unsaved = true;
    }
    // Paths the cache file knew and the folder no longer has are not written back.
    if (onDisk.size > 0 && [...onDisk.keys()].some((path) => !seen.has(path))) unsaved = true;
    return build(performance.now() - started, true);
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
        // The path was reported as changed: its content decides, not its stamp.
        read(file, false);
        continue;
      }
      // Gone, ignored, or a folder that was removed with what it held.
      const below = `${path}/`;
      const folderGone = !isDirectory(resolve(absoluteRoot, path));
      for (const known of [...files.keys()]) {
        if (known === path || (folderGone && known.startsWith(below))) {
          files.delete(known);
          unsaved = true;
        }
      }
    }
    return build(performance.now() - started, false);
  };

  const writeCache = async (): Promise<boolean> => {
    if (options.cache !== true || !unsaved) return false;
    const stored: DiskCache = { version: FACTS_VERSION, files: {}, facts: {} };
    for (const [path, entry] of files) {
      if (!('facts' in entry)) continue;
      stored.files[path] = [entry.stamp.size, entry.stamp.mtimeMs, entry.key];
      // One copy of the facts per content, under the path of the first file that has it.
      stored.facts[entry.key] ??= entry.facts;
    }
    unsaved = false;
    try {
      mkdirSync(cacheFolder, { recursive: true });
      // The cache is derived from the code: it does not belong in the project's history.
      const ignore = join(absoluteRoot, CACHE_FOLDER[0], '.gitignore');
      if (!existsSync(ignore)) writeFileSync(ignore, `${CACHE_FOLDER[1]}/\n`, 'utf8');
      const partial = `${cachePath}.${String(process.pid)}.tmp`;
      await writeFile(partial, JSON.stringify(stored), 'utf8');
      await rename(partial, cachePath);
      return true;
    } catch {
      // A folder that cannot be written to has no cache; indexing works without one.
      unsaved = true;
      return false;
    }
  };

  /** Writes are done one after the other: a caller that waits also waits for one under way. */
  let saving: Promise<boolean> = Promise.resolve(false);
  const saveCache = (): Promise<boolean> => {
    saving = saving.then(writeCache, writeCache);
    return saving;
  };

  return { root: absoluteRoot, indexAll, update, saveCache };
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
  const run = await indexer.indexAll();
  await indexer.saveCache();
  return run.graph;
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
