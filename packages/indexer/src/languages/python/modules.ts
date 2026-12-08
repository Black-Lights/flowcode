import type { EdgeConfidence } from '@flowcode/types';

const INIT = '__init__.py';

/** Where a dotted module name points inside the project. */
export interface ModuleLocation {
  /** The module's file (`x.py` or `x/__init__.py`), or null for a package with no `__init__.py`. */
  file: string | null;
  /** The package folder, when the module is a package. Submodules are looked up here. */
  packageDir: string | null;
}

export interface ResolvedModule extends ModuleLocation {
  confidence: EdgeConfidence;
}

/**
 * Resolves Python module names to project files from the file layout alone.
 *
 * Python finds a module by searching a list of root folders. Without running the
 * project that list is unknown, so it is inferred: the project root, the parent of every
 * top-level package (a folder with `__init__.py` whose parent has none), and every
 * folder of loose scripts (which Python puts first on the path when a script runs).
 */
export class PythonModuleIndex {
  private readonly files: ReadonlySet<string>;
  private readonly dirs: ReadonlySet<string>;
  private readonly packageRoots: readonly string[];
  private readonly scriptRoots: readonly string[];

  /** @param paths - POSIX paths of every Python file, relative to the project root. */
  constructor(paths: readonly string[]) {
    this.files = new Set(paths);

    const dirs = new Set<string>();
    const packageRoots = new Set<string>();
    const scriptRoots = new Set<string>();
    for (const path of paths) {
      const dir = dirname(path);
      for (let current = dir; !dirs.has(current); current = dirname(current)) {
        dirs.add(current);
        if (current === '') break;
      }
      if (this.isPackage(dir)) packageRoots.add(this.rootOfPackage(dir));
      else scriptRoots.add(dir);
    }
    this.dirs = dirs;
    this.packageRoots = [...packageRoots].sort();
    this.scriptRoots = [...scriptRoots].sort();
  }

  /**
   * Resolves an import as written in a file.
   * @param fromPath - Path of the importing file.
   * @param module - Dotted module name; empty for `from . import x`.
   * @param level - Leading dots of a relative import; 0 for an absolute import.
   * @returns The location, or null when the module is not in the project.
   */
  resolve(fromPath: string, module: string, level: number): ResolvedModule | null {
    const parts = module === '' ? [] : module.split('.');
    return level > 0
      ? this.resolveRelative(fromPath, parts, level)
      : this.resolveAbsolute(fromPath, parts);
  }

  /**
   * Looks up a submodule of a package.
   * @param packageDir - The package folder.
   * @param name - The submodule's name.
   * @returns The location, or null when there is no such submodule.
   */
  submodule(packageDir: string, name: string): ModuleLocation | null {
    return this.locate(packageDir, [name]);
  }

  private resolveRelative(fromPath: string, parts: string[], level: number): ResolvedModule | null {
    let base = dirname(fromPath);
    for (let i = 1; i < level; i++) {
      if (base === '') return null;
      base = dirname(base);
    }
    const location = this.locate(base, parts);
    return location ? { ...location, confidence: 'exact' } : null;
  }

  private resolveAbsolute(fromPath: string, parts: string[]): ResolvedModule | null {
    if (parts.length === 0) return null;

    // 1. The roots Python would certainly search for this file: the root of its own
    //    package, or its own folder when it is a loose script; then the project root.
    const dir = dirname(fromPath);
    const own = this.isPackage(dir) ? this.rootOfPackage(dir) : dir;
    for (const root of new Set([own, ''])) {
      const location = this.locate(root, parts);
      if (location) return { ...location, confidence: 'exact' };
    }

    // 2. Another package in the same repository (a monorepo sibling installed in the
    //    same environment). Trusted when exactly one package has that name.
    const [first] = parts;
    const siblings = this.packageRoots.filter(
      (root) => first !== undefined && this.isPackage(join(root, first)),
    );
    const inSiblings = this.locateIn(siblings, parts);
    if (inSiblings.length > 0) return this.pick(inSiblings);

    // 3. A loose module in some other folder. This only works if that folder happens to
    //    be on the path, so it is a guess.
    const inScripts = this.locateIn(this.scriptRoots, parts);
    const [guess] = inScripts;
    return guess ? { ...guess, confidence: 'heuristic' } : null;
  }

  private pick(locations: ModuleLocation[]): ResolvedModule | null {
    const [first] = locations;
    if (!first) return null;
    return { ...first, confidence: locations.length === 1 ? 'exact' : 'heuristic' };
  }

  private locateIn(roots: readonly string[], parts: string[]): ModuleLocation[] {
    const found: ModuleLocation[] = [];
    for (const root of roots) {
      const location = this.locate(root, parts);
      if (location) found.push(location);
    }
    return found;
  }

  private locate(base: string, parts: string[]): ModuleLocation | null {
    const path = parts.reduce(join, base);
    if (parts.length > 0 && this.files.has(`${path}.py`)) {
      return { file: `${path}.py`, packageDir: null };
    }
    const init = join(path, INIT);
    if (this.files.has(init)) return { file: init, packageDir: path };
    // A folder of Python files with no `__init__.py` is a namespace package.
    if (this.dirs.has(path)) return { file: null, packageDir: path };
    return null;
  }

  private isPackage(dir: string): boolean {
    return dir !== '' && this.files.has(join(dir, INIT));
  }

  /** The folder that must be on the path for the package holding `dir` to import. */
  private rootOfPackage(dir: string): string {
    let top = dir;
    while (this.isPackage(dirname(top))) top = dirname(top);
    return dirname(top);
  }
}

function dirname(path: string): string {
  const slash = path.lastIndexOf('/');
  return slash === -1 ? '' : path.slice(0, slash);
}

function join(base: string, name: string): string {
  return base === '' ? name : `${base}/${name}`;
}
