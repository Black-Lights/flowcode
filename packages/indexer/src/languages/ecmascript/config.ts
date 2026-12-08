import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * What JavaScript and TypeScript module resolution needs from a project besides its
 * source files: the `package.json` of each workspace package (its name and entry) and
 * the `tsconfig.json` files that define path aliases. It is read once per index and
 * passed to the cross-file pass as data, so that pass still reads no files.
 */

export interface PackageManifest {
  /** POSIX path of the folder that holds the `package.json`; empty for the project root. */
  dir: string;
  name: string;
  /** Entry files as written, most specific first: `exports["."]`, `types`, `module`, `main`. */
  entries: string[];
  /** Subpath exports as written: `./sub` to its target. */
  subpaths: Record<string, string>;
}

export interface TsConfigPaths {
  /** POSIX path of the folder that holds the `tsconfig.json`; empty for the project root. */
  dir: string;
  /** `compilerOptions.baseUrl` resolved to a POSIX path relative to the project root, or null. */
  baseUrl: string | null;
  /** `compilerOptions.paths`: a pattern with at most one `*` to its targets, relative to `baseUrl`. */
  paths: Record<string, string[]>;
}

export interface EcmaProjectConfig {
  packages: PackageManifest[];
  tsconfigs: TsConfigPaths[];
}

export const EMPTY_ECMA_CONFIG: EcmaProjectConfig = { packages: [], tsconfigs: [] };

const PACKAGE_JSON = 'package.json';
const TSCONFIG_NAMES = ['tsconfig.json', 'jsconfig.json'] as const;
const MAX_EXTENDS_DEPTH = 8;

/**
 * Reads the manifests and path aliases of a project.
 * @param root - Absolute path of the project folder.
 * @param sourcePaths - POSIX paths of the indexed JavaScript and TypeScript files. Only
 *   their folders and the folders above them are looked at.
 * @returns The configuration, sorted by folder so that the result is stable.
 */
export function readEcmaProjectConfig(
  root: string,
  sourcePaths: readonly string[],
): EcmaProjectConfig {
  const dirs = new Set<string>(['']);
  for (const path of sourcePaths) {
    for (let dir = dirname(path); !dirs.has(dir); dir = dirname(dir)) dirs.add(dir);
  }

  const config: EcmaProjectConfig = { packages: [], tsconfigs: [] };
  for (const dir of [...dirs].sort()) {
    const manifest = readManifest(root, dir);
    if (manifest) config.packages.push(manifest);
    for (const name of TSCONFIG_NAMES) {
      const paths = readTsConfig(root, toPosix(dir, name), 0);
      if (paths && (paths.baseUrl !== null || Object.keys(paths.paths).length > 0)) {
        config.tsconfigs.push({ ...paths, dir });
        break;
      }
    }
  }
  return config;
}

function readManifest(root: string, dir: string): PackageManifest | null {
  const json = readJson(join(root, dir, PACKAGE_JSON));
  if (!isRecord(json) || typeof json['name'] !== 'string') return null;

  const entries: string[] = [];
  const subpaths: Record<string, string> = {};
  const exportsField = json['exports'];
  if (typeof exportsField === 'string') entries.push(exportsField);
  else if (isRecord(exportsField)) {
    for (const [key, value] of Object.entries(exportsField)) {
      const target = exportTarget(value);
      if (target === null) continue;
      if (key === '.') entries.push(target);
      else if (key.startsWith('./')) subpaths[key] = target;
      // Conditions at the top level (`import`, `types`) describe the root entry.
      else if (!key.startsWith('.')) entries.push(target);
    }
  }
  for (const field of ['types', 'typings', 'module', 'main']) {
    const value = json[field];
    if (typeof value === 'string') entries.push(value);
  }
  return { dir, name: json['name'], entries: [...new Set(entries)], subpaths };
}

/** The file a conditional export points to: the first string found, types first. */
function exportTarget(value: unknown): string | null {
  if (typeof value === 'string') return value;
  if (!isRecord(value)) return null;
  for (const condition of ['types', 'import', 'default', 'require']) {
    const target = exportTarget(value[condition]);
    if (target !== null) return target;
  }
  for (const nested of Object.values(value)) {
    const target = exportTarget(nested);
    if (target !== null) return target;
  }
  return null;
}

/** Reads `baseUrl` and `paths`, following a relative `extends` when the file sets neither. */
function readTsConfig(
  root: string,
  path: string,
  depth: number,
): Omit<TsConfigPaths, 'dir'> | null {
  const json = readJson(join(root, path));
  if (!isRecord(json)) return null;
  const options = isRecord(json['compilerOptions']) ? json['compilerOptions'] : {};
  const dir = dirname(path);

  let inherited: Omit<TsConfigPaths, 'dir'> | null = null;
  const parent = json['extends'];
  if (typeof parent === 'string' && parent.startsWith('.') && depth < MAX_EXTENDS_DEPTH) {
    const target = normalize(toPosix(dir, parent.endsWith('.json') ? parent : `${parent}.json`));
    if (target !== null) inherited = readTsConfig(root, target, depth + 1);
  }

  const baseUrl =
    typeof options['baseUrl'] === 'string'
      ? normalize(toPosix(dir, options['baseUrl']))
      : (inherited?.baseUrl ?? null);

  let paths = inherited?.paths ?? {};
  if (isRecord(options['paths'])) {
    paths = {};
    for (const [pattern, targets] of Object.entries(options['paths'])) {
      if (!Array.isArray(targets)) continue;
      paths[pattern] = targets.filter((target): target is string => typeof target === 'string');
    }
  }
  // Without `baseUrl`, `paths` are relative to the file that declares them.
  return {
    baseUrl: baseUrl ?? (isRecord(options['paths']) ? dir : (inherited?.baseUrl ?? null)),
    paths,
  };
}

function readJson(file: string): unknown {
  if (!existsSync(file)) return null;
  try {
    return JSON.parse(stripJsonComments(readFileSync(file, 'utf8')));
  } catch {
    return null;
  }
}

/**
 * Removes what a `tsconfig.json` may hold and JSON may not: comments and commas before a
 * closing bracket. Strings are left alone.
 */
export function stripJsonComments(text: string): string {
  let out = '';
  let inString = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i] ?? '';
    const next = text[i + 1];
    if (inString) {
      out += char;
      if (char === '\\') {
        out += next ?? '';
        i++;
      } else if (char === '"') inString = false;
    } else if (char === '"') {
      inString = true;
      out += char;
    } else if (char === '/' && next === '/') {
      while (i < text.length && text[i] !== '\n') i++;
      out += '\n';
    } else if (char === '/' && next === '*') {
      const end = text.indexOf('*/', i + 2);
      i = end === -1 ? text.length : end + 1;
    } else {
      out += char;
    }
  }
  return out.replace(/,(\s*[}\]])/g, '$1');
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function toPosix(dir: string, name: string): string {
  return dir === '' ? name : `${dir}/${name}`;
}

function dirname(path: string): string {
  const slash = path.lastIndexOf('/');
  return slash === -1 ? '' : path.slice(0, slash);
}

/** Resolves `.` and `..` in a POSIX path. Returns null when it climbs out of the project. */
export function normalize(path: string): string | null {
  const parts: string[] = [];
  for (const part of path.split('/')) {
    if (part === '' || part === '.') continue;
    if (part === '..') {
      if (parts.length === 0) return null;
      parts.pop();
    } else parts.push(part);
  }
  return parts.join('/');
}
