import type { ModuleLocation, ResolvedModule } from '../../resolve/rules';
import { ProjectScopes } from '../../resolve/scopes';

import { PYTHON_STDLIB_MODULES } from './builtins';

const INIT = '__init__.py';

/**
 * Resolves Python module names to project files from the file layout alone.
 *
 * Python finds a module by searching a list of root folders. Without running the
 * project that list is unknown, so it is inferred: the project root, the parent of every
 * top-level package (a folder with `__init__.py` whose parent has none), and every
 * folder of loose scripts (which Python puts first on the path when a script runs).
 *
 * A project folder can hold sub-projects (see `ProjectScopes`). An import is followed into
 * another sub-project only when it names exactly one place among the nearest candidates;
 * when several copies of a package are equally near, the import is left unresolved
 * rather than tied to one of them by chance.
 */
export class PythonModuleIndex {
  private readonly files: ReadonlySet<string>;
  private readonly dirs: ReadonlySet<string>;
  private readonly packageRoots: readonly string[];
  private readonly scriptRoots: readonly string[];

  /**
   * @param paths - POSIX paths of every Python file, relative to the project root.
   * @param scopes - The sub-projects of the project.
   */
  constructor(
    paths: readonly string[],
    private readonly scopes: ProjectScopes = new ProjectScopes(),
  ) {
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
    //    package, or its own folder when it is a loose script; then the folder of each
    //    project around it, out to the project root.
    const dir = dirname(fromPath);
    const own = this.isPackage(dir) ? this.rootOfPackage(dir) : dir;
    for (const root of new Set([own, ...this.scopes.chain(fromPath)])) {
      const location = this.locate(root, parts);
      if (location) return { ...location, confidence: 'exact' };
    }

    // 2. Another package in the same repository (a monorepo sibling installed in the
    //    same environment). Trusted when exactly one package has that name.
    const [first] = parts;
    const siblings = this.packageRoots.filter(
      (root) => first !== undefined && this.isPackage(join(root, first)),
    );
    const inSiblings = this.pick(fromPath, this.locateIn(siblings, parts), 'exact');
    if (inSiblings !== undefined) return inSiblings;

    // 3. A loose module in some other folder. This only works if that folder happens to
    //    be on the path, so it is a guess; and it is not made for the name of a standard
    //    module, which is what `import inspect` means wherever a script has that name.
    if (first !== undefined && PYTHON_STDLIB_MODULES.has(first)) return null;
    return this.pick(fromPath, this.locateIn(this.scriptRoots, parts), 'heuristic') ?? null;
  }

  /**
   * Chooses among the places a module name was found in.
   * @param whenOnlyOne - How sure a single candidate is.
   * @returns The module; null when the nearest candidates are copies in other
   *   sub-projects, which no rule can choose between; undefined when there is none.
   */
  private pick(
    fromPath: string,
    found: readonly FoundModule[],
    whenOnlyOne: ResolvedModule['confidence'],
  ): ResolvedModule | null | undefined {
    if (found.length === 0) return undefined;
    const nearest = this.scopes.nearest(fromPath, found, (candidate) => candidate.root);
    const [first] = nearest;
    if (!first) return undefined;
    if (nearest.length === 1) return { ...first.location, confidence: whenOnlyOne };
    // Several candidates inside the file's own sub-project: a guess, as it always was.
    const own = this.scopes.of(fromPath);
    const allOwn = nearest.every((candidate) => this.scopes.of(placeOf(candidate)) === own);
    return allOwn ? { ...first.location, confidence: 'heuristic' } : null;
  }

  private locateIn(roots: readonly string[], parts: string[]): FoundModule[] {
    const found: FoundModule[] = [];
    for (const root of roots) {
      const location = this.locate(root, parts);
      if (location) found.push({ root, location });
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

/** A module found by searching one root folder. */
interface FoundModule {
  root: string;
  location: ModuleLocation;
}

/** A path inside the found module, for asking which sub-project it is in. */
function placeOf(found: FoundModule): string {
  return found.location.file ?? `${found.location.packageDir ?? found.root}/`;
}

function dirname(path: string): string {
  const slash = path.lastIndexOf('/');
  return slash === -1 ? '' : path.slice(0, slash);
}

function join(base: string, name: string): string {
  return base === '' ? name : `${base}/${name}`;
}
