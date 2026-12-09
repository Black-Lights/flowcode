import { existsSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Sub-projects of an indexed folder.
 *
 * A folder that holds a project of its own (it has a `.git`, a `pyproject.toml`, a
 * `setup.py` or a `package.json`) is a separate scope for resolving names. Inside one
 * scope a name may be matched by guessing, as before. Across scopes nothing is guessed:
 * an import leads into another scope only when it names exactly one place there, and a
 * call is matched by name only to scopes the caller's scope imports from. Without this,
 * a folder with several copies of one project (worktrees, forks side by side) is drawn
 * as one tangle in which every copy calls every other.
 */

/** Files and folders whose presence makes a folder a project of its own. */
export const SCOPE_MARKERS = ['.git', 'pyproject.toml', 'setup.py', 'package.json'] as const;

/**
 * Finds the sub-projects of a project folder.
 * @param root - Absolute path of the project folder.
 * @param sourcePaths - POSIX paths of the indexed files. Only their folders and the
 *   folders above them are looked at.
 * @returns POSIX paths of the folders that hold a marker, sorted. The project folder
 *   itself is not listed: it is always a scope.
 */
export function readProjectScopes(root: string, sourcePaths: readonly string[]): string[] {
  const dirs = new Set<string>();
  for (const path of sourcePaths) {
    for (let dir = dirname(path); dir !== '' && !dirs.has(dir); dir = dirname(dir)) dirs.add(dir);
  }
  return [...dirs]
    .filter((dir) => SCOPE_MARKERS.some((marker) => existsSync(join(root, dir, marker))))
    .sort();
}

export class ProjectScopes {
  /** Scope folders, the longest path first, ending with the project folder (`''`). */
  private readonly roots: readonly string[];
  private readonly byDir = new Map<string, string>();

  /** @param roots - POSIX paths of the sub-project folders, relative to the project root. */
  constructor(roots: readonly string[] = []) {
    this.roots = [...new Set([...roots.filter((root) => root !== ''), ''])].sort(
      (a, b) => b.length - a.length || (a < b ? -1 : 1),
    );
  }

  /** True when the project has no sub-projects: everything is one scope. */
  get single(): boolean {
    return this.roots.length === 1;
  }

  /** The scope a file or folder belongs to: the nearest scope folder above it, or itself. */
  of(path: string): string {
    const dir = dirname(path);
    const known = this.byDir.get(dir);
    if (known !== undefined && !this.isRoot(path)) return known;
    const found = this.roots.find((root) => inside(root, path)) ?? '';
    if (!this.isRoot(path)) this.byDir.set(dir, found);
    return found;
  }

  /** The scopes around a path, the nearest first, ending with the project folder. */
  chain(path: string): string[] {
    return this.roots.filter((root) => inside(root, path));
  }

  /** Whether `outer` is `inner` or a scope around it. */
  encloses(outer: string, inner: string): boolean {
    return inside(outer, inner);
  }

  /**
   * How near a place is to a file: the position, in the chain of scopes around the file,
   * of the first scope that also holds the place. 0 is the file's own scope.
   */
  distance(fromPath: string, place: string): number {
    const index = this.chain(fromPath).findIndex((root) => inside(root, place));
    return index === -1 ? Number.MAX_SAFE_INTEGER : index;
  }

  /**
   * Keeps the places nearest to a file. Places in the file's own scope come first, then
   * those in the next scope out, and so on: of several candidates, only the ones that
   * share the innermost scope with the file are kept.
   */
  nearest<T>(fromPath: string, candidates: readonly T[], placeOf: (candidate: T) => string): T[] {
    if (this.single || candidates.length <= 1) return [...candidates];
    let best = Number.MAX_SAFE_INTEGER;
    let kept: T[] = [];
    for (const candidate of candidates) {
      const distance = this.distance(fromPath, placeOf(candidate));
      if (distance < best) {
        best = distance;
        kept = [candidate];
      } else if (distance === best) kept.push(candidate);
    }
    return kept;
  }

  private isRoot(path: string): boolean {
    return this.roots.includes(path);
  }
}

/** Whether a path is a folder or lies under it. Every path is inside the project folder. */
function inside(folder: string, path: string): boolean {
  return folder === '' || path === folder || path.startsWith(`${folder}/`);
}

function dirname(path: string): string {
  const slash = path.lastIndexOf('/');
  return slash === -1 ? '' : path.slice(0, slash);
}

/** Path patterns of test code, in any of the indexed languages. */
const TEST_PATH =
  /(^|\/)(tests?|__tests__|__mocks__|testing|e2e|spec|specs)\/|(^|\/)(test_[^/]*|[^/]*_test|conftest)\.py$|\.(test|spec)\.[cm]?[jt]sx?$/i;

/**
 * Whether a file is test code. A fake or a stub written for a test shares its method
 * names with the real thing on purpose, so code outside the tests is never matched to it
 * by name.
 */
export function isTestPath(path: string): boolean {
  return TEST_PATH.test(path);
}
