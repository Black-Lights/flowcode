import { existsSync, lstatSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import ignore from 'ignore';
import type { Ignore } from 'ignore';

import type { CodeLanguage } from '@flowcode/types';

/** Directories that never hold project source, skipped even with no `.gitignore`. */
const IGNORED_DIRECTORIES: ReadonlySet<string> = new Set([
  '.git',
  '.hg',
  '.svn',
  'node_modules',
  '__pycache__',
  '.venv',
  'venv',
  '.tox',
  '.nox',
  '.mypy_cache',
  '.pytest_cache',
  '.ruff_cache',
  '.eggs',
  'site-packages',
  '.flowcode',
  'graphify-out',
]);

const IGNORED_DIRECTORY_SUFFIX = '.egg-info';
const GITIGNORE = '.gitignore';

export interface ScannedFile {
  /** POSIX path relative to the project root. */
  path: string;
  absolutePath: string;
  language: CodeLanguage;
}

export interface ScanOptions {
  /** Maps a lower-case extension with its dot (`.py`) to a language. */
  languageByExtension: ReadonlyMap<string, CodeLanguage>;
}

/** The rules of one `.gitignore`, which apply to paths below the folder that holds it. */
interface IgnoreRules {
  /** POSIX path of the folder that holds the file; empty for the project root. */
  base: string;
  rules: Ignore;
}

/**
 * Lists the source files of a project in a stable order. Skips dependency and cache
 * folders, anything matched by a `.gitignore` at any level, and symbolic links.
 * @param root - Absolute path of the project folder.
 * @param options - Which extensions to index.
 * @returns The files, sorted by path.
 */
export function scanProject(root: string, options: ScanOptions): ScannedFile[] {
  const files: ScannedFile[] = [];
  walk(root, '', [], options, files);
  return files.sort((a, b) => compare(a.path, b.path));
}

/**
 * Decides whether one path is a source file `scanProject` would list, without walking the
 * project: used when a single file changes. The same rules apply: no dependency or cache
 * folders, nothing a `.gitignore` above it matches, no symbolic links.
 * @param root - Absolute path of the project folder.
 * @param path - POSIX path relative to the root.
 * @param options - Which extensions to index.
 * @returns The file, or null when it does not exist or is not indexed.
 */
export function scanPath(root: string, path: string, options: ScanOptions): ScannedFile | null {
  const parts = path.split('/').filter(Boolean);
  const name = parts.at(-1);
  if (name === undefined) return null;
  const language = options.languageByExtension.get(extensionOf(name));
  if (language === undefined) return null;

  let active: readonly IgnoreRules[] = withLocalRules(root, '', []);
  let relative = '';
  let absolute = root;
  for (const folder of parts.slice(0, -1)) {
    relative = relative === '' ? folder : `${relative}/${folder}`;
    absolute = join(absolute, folder);
    if (IGNORED_DIRECTORIES.has(folder) || folder.endsWith(IGNORED_DIRECTORY_SUFFIX)) return null;
    if (isIgnored(relative, true, active)) return null;
    active = withLocalRules(absolute, relative, active);
  }
  if (isIgnored(path, false, active)) return null;

  const absolutePath = join(absolute, name);
  try {
    if (!lstatSync(absolutePath).isFile()) return null;
  } catch {
    return null;
  }
  return { path, absolutePath, language };
}

/**
 * Tells whether a folder name alone rules a path out, whatever any `.gitignore` says. A
 * file watcher uses it to stay out of `node_modules` and the like.
 */
export function isIgnoredFolderName(name: string): boolean {
  return IGNORED_DIRECTORIES.has(name) || name.endsWith(IGNORED_DIRECTORY_SUFFIX);
}

function walk(
  absolute: string,
  relative: string,
  inherited: readonly IgnoreRules[],
  options: ScanOptions,
  files: ScannedFile[],
): void {
  const active = withLocalRules(absolute, relative, inherited);

  for (const entry of readdirSync(absolute, { withFileTypes: true })) {
    const path = relative === '' ? entry.name : `${relative}/${entry.name}`;
    const absolutePath = join(absolute, entry.name);

    if (entry.isDirectory()) {
      if (IGNORED_DIRECTORIES.has(entry.name)) continue;
      if (entry.name.endsWith(IGNORED_DIRECTORY_SUFFIX)) continue;
      if (isIgnored(path, true, active)) continue;
      walk(absolutePath, path, active, options, files);
    } else if (entry.isFile()) {
      const language = options.languageByExtension.get(extensionOf(entry.name));
      if (language === undefined || isIgnored(path, false, active)) continue;
      files.push({ path, absolutePath, language });
    }
    // Symbolic links are neither: they are skipped, which also avoids cycles.
  }
}

function withLocalRules(
  absolute: string,
  relative: string,
  inherited: readonly IgnoreRules[],
): readonly IgnoreRules[] {
  const file = join(absolute, GITIGNORE);
  if (!existsSync(file)) return inherited;
  return [...inherited, { base: relative, rules: ignore().add(readFileSync(file, 'utf8')) }];
}

function isIgnored(path: string, isDirectory: boolean, active: readonly IgnoreRules[]): boolean {
  for (const { base, rules } of active) {
    const local = base === '' ? path : path.slice(base.length + 1);
    if (rules.ignores(isDirectory ? `${local}/` : local)) return true;
  }
  return false;
}

function extensionOf(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot <= 0 ? '' : name.slice(dot).toLowerCase();
}

function compare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}
